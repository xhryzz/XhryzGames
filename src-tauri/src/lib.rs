mod auth;
mod autostart;
mod booster;
mod games;
mod hardware;
mod latency;
mod notifications;
mod safety;
mod services;
mod sessions;
mod telemetry;
mod tweaks;
mod updater;

use booster::BoosterState;
use latency::LatencyState;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::window::Color;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use telemetry::TelemetryState;
use windows::core::PCWSTR;
use windows::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};

fn promote_window_foreground(window: &tauri::WebviewWindow) {
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.maximize();
    let _ = window.set_always_on_top(true);
    let _ = window.set_focus();

    let win_clone = window.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(450));
        let _ = win_clone.set_always_on_top(false);
        let _ = win_clone.set_focus();
    });
}

#[tauri::command]
fn focus_main_window(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        promote_window_foreground(&window);
    }
}

#[tauri::command]
fn minimize_to_tray(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
    notifications::notify_minimized_to_tray();
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err("Solo se permiten enlaces http/https.".to_string());
    }
    Command::new("cmd")
        .args(["/C", "start", "", trimmed])
        .creation_flags(safety::CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("No se pudo abrir el enlace en el navegador: {}", e))?;
    Ok(())
}

fn show_error_dialog(title: &str, message: &str) {
    let title_w: Vec<u16> = title.encode_utf16().chain(std::iter::once(0)).collect();
    let msg_w: Vec<u16> = message.encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        let _ = MessageBoxW(
            None,
            PCWSTR(msg_w.as_ptr()),
            PCWSTR(title_w.as_ptr()),
            MB_OK | MB_ICONERROR,
        );
    }
}

fn append_crash_log(msg: &str) {
    let path = safety::app_data_dir().join("crash.log");
    let ts = chrono::Local::now().format("%Y-%m-%d %H:%M:%S");
    let line = format!("[{}] {}\n", ts, msg);
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
    {
        use std::io::Write;
        let _ = f.write_all(line.as_bytes());
    }
}

fn has_other_instance_running() -> bool {
    let current_pid = std::process::id();
    let mut sys = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing()),
    );
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());
    sys.processes().iter().any(|(pid, p)| {
        pid.as_u32() != current_pid
            && p.name()
                .to_string_lossy()
                .eq_ignore_ascii_case("xhryzgames.exe")
    })
}

fn create_main_window(app: &tauri::App, start_minimized: bool) -> Result<tauri::WebviewWindow, String> {
    // Isolate elevated vs non-elevated WebView2 user data folders to prevent Windows 11 UAC lock/ACL crashes
    let folder_name = if safety::is_elevated() {
        "WebView2_Admin"
    } else {
        "WebView2_User"
    };
    let primary_dir = safety::app_data_dir().join(folder_name);
    let _ = std::fs::create_dir_all(&primary_dir);

    // Clean any stale WebView2 lockfile if no other XhryzGames instance is running
    if !has_other_instance_running() {
        let _ = std::fs::remove_file(primary_dir.join("EBWebView").join("lockfile"));
        let _ = std::fs::remove_file(primary_dir.join("lockfile"));
    }

    let build_with_dir = |data_dir: PathBuf| {
        WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
            .title("XhryzGames")
            .inner_size(1200.0, 760.0)
            .min_inner_size(980.0, 640.0)
            .resizable(true)
            .center()
            .maximized(!start_minimized)
            .focused(!start_minimized)
            .visible(!start_minimized)
            .decorations(false)
            .transparent(false)
            .background_color(Color(17, 19, 23, 255))
            .data_directory(data_dir)
            .build()
    };

    match build_with_dir(primary_dir.clone()) {
        Ok(win) => Ok(win),
        Err(first_err) => {
            append_crash_log(&format!(
                "WEBVIEW_PRIMARY_ERR ({}): {}",
                primary_dir.display(),
                first_err
            ));
            // Self-healing fallback: retry with a brand-new isolated temp folder
            let fallback_dir = std::env::temp_dir()
                .join("XhryzGames_WV2")
                .join(format!("session_{}", std::process::id()));
            let _ = std::fs::create_dir_all(&fallback_dir);
            build_with_dir(fallback_dir.clone()).map_err(|second_err| {
                format!(
                    "No se pudo inicializar WebView2.\n\nIntento 1 ({}): {}\nIntento 2 ({}): {}\n\nAsegúrate de tener Microsoft Edge WebView2 Runtime instalado o repáralo desde Configuración > Aplicaciones.",
                    primary_dir.display(),
                    first_err,
                    fallback_dir.display(),
                    second_err
                )
            })
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    std::panic::set_hook(Box::new(|info| {
        let msg = format!("PANIC: {}", info);
        append_crash_log(&msg);
        show_error_dialog(
            "XhryzGames — Error inesperado",
            &format!(
                "XhryzGames encontró un fallo inesperado y se ha registrado en %LOCALAPPDATA%\\XhryzGames\\crash.log.\n\nDetalle: {}",
                info
            ),
        );
    }));

    let start_minimized = std::env::args().any(|a| a.eq_ignore_ascii_case("--minimized"));

    let run_result = tauri::Builder::default()
        .setup(move |app| {
            let main_win = match create_main_window(app, start_minimized) {
                Ok(w) => w,
                Err(e) => {
                    append_crash_log(&format!("MAIN_WINDOW_FATAL: {}", e));
                    show_error_dialog("XhryzGames — No se pudo abrir la ventana", &e);
                    return Err(e.into());
                }
            };

            // Native System Tray (non-fatal if Windows shell tray is temporarily unavailable)
            let tray_res: Result<(), Box<dyn std::error::Error>> = (|| {
                let open_item =
                    MenuItem::with_id(app, "tray_open", "Abrir XhryzGames", true, None::<&str>)?;
                let ram_item =
                    MenuItem::with_id(app, "tray_ram", "Liberar RAM ahora", true, None::<&str>)?;
                let quit_item = MenuItem::with_id(
                    app,
                    "tray_quit",
                    "Salir completamente",
                    true,
                    None::<&str>,
                )?;
                let tray_menu = Menu::with_items(app, &[&open_item, &ram_item, &quit_item])?;

                let mut tray_builder = TrayIconBuilder::with_id("xhryzgames-tray")
                    .tooltip("XhryzGames — Activo en segundo plano")
                    .menu(&tray_menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "tray_open" => {
                            if let Some(win) = app.get_webview_window("main") {
                                promote_window_foreground(&win);
                            }
                        }
                        "tray_ram" => {
                            std::thread::spawn(|| {
                                let _ = booster::trim_working_sets_internal();
                            });
                        }
                        "tray_quit" => {
                            let booster_state = app.state::<BoosterState>();
                            let latency_state = app.state::<LatencyState>();
                            let _ = latency_state.set_low_latency(false);
                            let _ =
                                booster::restore_eco_mode_apps(&booster_state.eco_throttled_pids);
                            let _ = services::resume_paused_services(&booster_state.paused_services);
                            app.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            if let Some(win) = tray.app_handle().get_webview_window("main") {
                                promote_window_foreground(&win);
                            }
                        }
                    });

                if let Some(icon) = app.default_window_icon().cloned() {
                    tray_builder = tray_builder.icon(icon);
                }
                let _ = tray_builder.build(app)?;
                Ok(())
            })();

            if let Err(e) = tray_res {
                append_crash_log(&format!("TRAY_INIT_WARN: {}", e));
            }

            // Start Auto-Turbo background game detector (works even while minimized to System Tray)
            booster::start_auto_game_watcher(app.handle().clone());

            if !start_minimized {
                promote_window_foreground(&main_win);
            }
            Ok(())
        })
        .manage(TelemetryState::new())
        .manage(BoosterState::new())
        .manage(LatencyState::new())
        .invoke_handler(tauri::generate_handler![
            focus_main_window,
            minimize_to_tray,
            open_external_url,
            // Auth & HWID
            auth::get_machine_hwid,
            auth::save_auth_session,
            auth::load_auth_session,
            auth::clear_auth_session,
            // Telemetry
            telemetry::get_telemetry,
            // Latency & Timer Resolution
            latency::get_timer_resolution,
            latency::set_low_latency_timer,
            latency::measure_network_ping,
            // Safety & Backup
            safety::get_safety_status,
            safety::create_restore_point,
            safety::restore_factory_defaults,
            safety::restart_windows_now,
            safety::cancel_windows_restart,
            // Booster / Turbo / Eco / Active Session Guardian
            booster::trim_ram_now,
            booster::get_booster_state,
            booster::update_booster_config,
            booster::get_running_background_apps,
            booster::get_active_game_session,
            booster::stop_game_session_guardian,
            booster::activate_turbo_boost,
            booster::deactivate_turbo_boost,
            booster::boost_process_by_name,
            // Tweaks & Cleaner
            tweaks::get_all_tweaks,
            tweaks::apply_tweak,
            tweaks::apply_gaming_preset,
            tweaks::apply_potato_preset,
            tweaks::flush_dns_cache,
            tweaks::scan_junk_files,
            tweaks::clean_junk_files,
            // Games
            games::scan_games,
            games::pick_game_executable,
            games::add_custom_game,
            games::remove_custom_game,
            games::launch_game_with_turbo,
            // Sessions history, Autostart & Mandatory Auto-Updater
            sessions::get_game_sessions,
            sessions::clear_game_sessions,
            autostart::get_autostart_enabled,
            autostart::set_autostart_enabled,
            updater::check_for_update,
            updater::install_mandatory_update,
        ])
        .run(tauri::generate_context!());

    if let Err(e) = run_result {
        let msg = format!("TAURI_RUN_ERROR: {}", e);
        append_crash_log(&msg);
        show_error_dialog(
            "XhryzGames — Error al iniciar",
            &format!("No se pudo arrancar XhryzGames.\n\nDetalle: {}", e),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::{SocketAddr, TcpStream};
    use std::time::{Duration, Instant};
    use winreg::enums::*;
    use winreg::RegKey;

    #[test]
    fn test_real_telemetry_and_power_plan() {
        let state = TelemetryState::new();
        std::thread::sleep(Duration::from_millis(150));
        let mut sys = state.system.lock().unwrap();
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let total_gb = sys.total_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
        let cpu_name = sys.cpus().first().map(|c| c.brand().trim().to_string()).unwrap_or_default();
        let (guid, plan_name) = safety::get_active_power_plan();
        println!(
            "[TEST TELEMETRY] CPU: {} | RAM Total: {:.2} GB | Power Plan: {} ({})",
            cpu_name, total_gb, plan_name, guid
        );
        assert!(total_gb > 1.0, "RAM total debe ser > 1 GB");
        assert!(!cpu_name.is_empty(), "Nombre de CPU no debe estar vacío");
        assert!(!guid.is_empty(), "Debe detectarse el GUID del plan de energía activo");
    }

    #[test]
    fn test_real_timer_resolution_05ms_lock_and_release() {
        let lat = LatencyState::new();
        let before = lat.query();
        let locked = lat.set_low_latency(true).expect("NtSetTimerResolution(true) falló");
        let after_release = lat.set_low_latency(false).expect("NtSetTimerResolution(false) falló");
        println!(
            "[TEST TIMER] Antes: {:.2} ms | Bloqueado: {:.2} ms (min hw {:.2} ms) | Liberado: {:.2} ms",
            before.current_ms, locked.current_ms, locked.max_ms, after_release.current_ms
        );
        assert!(locked.low_latency_locked);
        assert!(locked.current_ms <= 1.05, "Timer bloqueado debe bajar a <= 1.0 ms (obtenido {:.2} ms)", locked.current_ms);
        assert!(!after_release.low_latency_locked);
    }

    #[test]
    fn test_real_network_tcp_ping() {
        let addr = SocketAddr::from(([1, 1, 1, 1], 443));
        let start = Instant::now();
        let ok = TcpStream::connect_timeout(&addr, Duration::from_millis(2000)).is_ok();
        let ms = start.elapsed().as_secs_f64() * 1000.0;
        println!("[TEST PING] 1.1.1.1:443 reachable={} rtt={:.2} ms", ok, ms);
        assert!(ok, "Debe poder medir latencia TCP contra 1.1.1.1:443");
        assert!(ms > 0.0 && ms < 2000.0);
    }

    #[test]
    fn test_real_tweaks_registry_read_all_13() {
        let list = tweaks::get_all_tweaks();
        println!("[TEST TWEAKS] Total cargados: {}", list.len());
        for t in &list {
            println!("  - [{}] {} => enabled={}", t.category, t.id, t.enabled);
        }
        assert_eq!(list.len(), 13, "Deben existir exactamente 13 tweaks reales (incluyendo MPO)");
        assert!(list.iter().any(|t| t.id == "disable_mpo"));
    }

    #[test]
    fn test_real_gpu_and_sensors_snapshot() {
        let hw = hardware::sample_hardware_once();
        println!(
            "[TEST HARDWARE] GPU: {} | Usage: {:?}% | VRAM: {:?}/{:?} GB | GPU Temp: {:?} C | CPU Temp: {:?} C",
            hw.gpu_name, hw.gpu_usage_percent, hw.vram_used_gb, hw.vram_total_gb, hw.gpu_temp_c, hw.cpu_temp_c
        );
        assert!(!hw.gpu_name.is_empty(), "Debe detectarse un adaptador gráfico");
    }

    #[test]
    fn test_updater_semver_comparison() {
        assert!(updater::parse_semver("v3.2.0") > updater::parse_semver("3.1.0"));
        assert!(updater::parse_semver("3.1.1") > updater::parse_semver("3.1.0"));
        assert_eq!(updater::parse_semver("v3.1.0"), updater::parse_semver("3.1.0"));
    }

    #[test]
    fn test_real_autostart_roundtrip() {
        let was_enabled = autostart::is_autostart_enabled_internal();
        if was_enabled {
            // Live elevated task already configured by the user; do not disrupt it from a non-elevated test runner.
            println!("[TEST AUTOSTART] Tarea de inicio automático activa y detectada correctamente.");
            return;
        }
        let on = autostart::set_autostart_enabled(true).expect("set_autostart_enabled(true) falló");
        assert!(on);
        assert!(autostart::is_autostart_enabled_internal());
        let off = autostart::set_autostart_enabled(false).expect("set_autostart_enabled(false) falló");
        assert!(!off);
        assert!(!autostart::is_autostart_enabled_internal());
        println!("[TEST AUTOSTART] Task Scheduler COM / fallback roundtrip verificado.");
    }

    #[test]
    fn test_real_junk_scanner() {
        let scans = tweaks::scan_junk_files_sync();
        let total_mb: f64 = scans.iter().map(|s| s.size_mb).sum();
        println!("[TEST CLEANER] Categorías: {} | Total recuperable: {:.2} MB", scans.len(), total_mb);
        assert_eq!(scans.len(), 5);
        assert!(scans.iter().any(|s| s.id == "user_temp" && s.available));
    }

    #[test]
    fn test_real_games_scanner() {
        let detected = games::scan_installed_games_internal();
        println!("[TEST GAMES] Juegos detectados: {}", detected.len());
        for g in detected.iter().take(5) {
            println!("  - [{}] {} ({})", g.platform, g.name, g.install_dir);
        }
    }

    #[test]
    fn test_real_ram_trim_and_chrome_protection() {
        let cfg = booster::BoosterConfig::default();
        assert!(cfg.eco_mode_apps, "Modo Eco debe estar activo por defecto");
        for browser in ["chrome.exe", "msedge.exe", "firefox.exe", "Discord.exe", "Spotify.exe"] {
            assert!(
                cfg.whitelist.iter().any(|w| w.eq_ignore_ascii_case(browser)),
                "{} debe estar protegido en whitelist por defecto",
                browser
            );
            assert!(
                !cfg.target_processes.iter().any(|t| t.eq_ignore_ascii_case(browser)),
                "{} NO debe estar en target_processes por defecto",
                browser
            );
        }

        let res = booster::trim_working_sets_internal();
        println!(
            "[TEST RAM TRIM] Procesos recortados: {} | MB liberados: {:.1} | Libre ahora: {:.2} GB",
            res.processes_trimmed, res.mb_freed, res.ram_free_after_gb
        );
        assert!(res.processes_trimmed > 0, "WinAPI EmptyWorkingSet debe recortar al menos 1 proceso");
    }

    #[test]
    fn test_registry_read_write_cleanup_roundtrip() {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let sub = "Software\\XhryzGamesSelfTestTemp";
        let (key, _) = hkcu.create_subkey(sub).expect("create_subkey HKCU falló");
        key.set_value("TestVal", &42u32).expect("set_value falló");
        let read_back: u32 = key.get_value("TestVal").expect("get_value falló");
        assert_eq!(read_back, 42);
        hkcu.delete_subkey_all(sub).expect("limpieza de clave temporal falló");
        println!("[TEST REGISTRY] Lectura, escritura y borrado HKCU verificados.");
    }
}
