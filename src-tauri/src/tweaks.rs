use crate::safety::{
    backup_registry_value_once, decode_windows_oem, is_elevated, open_hive, CREATE_NO_WINDOW,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use winreg::enums::*;
use winreg::RegKey;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TweakInfo {
    pub id: String,
    pub category: String, // "gpu" | "cpu" | "input" | "network" | "windows"
    pub title: String,
    pub description: String,
    pub impact_tag: String,
    pub registry_hint: String,
    pub enabled: bool,
    pub requires_admin: bool,
    pub requires_reboot: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TweakApplyResult {
    pub id: String,
    pub enabled: bool,
    pub message: String,
    pub requires_reboot: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PotatoPresetResult {
    pub applied_count: usize,
    pub skipped_admin: usize,
    pub requires_reboot: bool,
    pub reboot_tweaks: Vec<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CleanTargetScan {
    pub id: String,
    pub name: String,
    pub description: String,
    pub paths: Vec<String>,
    pub size_bytes: u64,
    pub size_mb: f64,
    pub file_count: usize,
    pub available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CleanExecutionResult {
    pub total_freed_bytes: u64,
    pub total_freed_mb: f64,
    pub files_deleted: usize,
    pub files_skipped: usize,
    pub per_target: Vec<TargetCleanSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TargetCleanSummary {
    pub id: String,
    pub name: String,
    pub freed_mb: f64,
    pub deleted_files: usize,
    pub skipped_files: usize,
}

fn read_dword(hive: &str, subkey: &str, value_name: &str) -> Option<u32> {
    let root = open_hive(hive).ok()?;
    let key = root.open_subkey_with_flags(subkey, KEY_READ).ok()?;
    key.get_value::<u32, _>(value_name).ok()
}

fn read_string(hive: &str, subkey: &str, value_name: &str) -> Option<String> {
    let root = open_hive(hive).ok()?;
    let key = root.open_subkey_with_flags(subkey, KEY_READ).ok()?;
    key.get_value::<String, _>(value_name).ok()
}

fn write_dword_safe(
    hive: &str,
    subkey: &str,
    value_name: &str,
    value: u32,
    tweak_id: &str,
) -> Result<(), String> {
    backup_registry_value_once(hive, subkey, value_name, tweak_id)?;
    let root = open_hive(hive)?;
    let (key, _) = root
        .create_subkey(subkey)
        .map_err(|e| format!("Sin acceso a {}\\{}: {}", hive, subkey, e))?;
    key.set_value(value_name, &value)
        .map_err(|e| format!("No se pudo escribir {}: {}", value_name, e))
}

fn write_string_safe(
    hive: &str,
    subkey: &str,
    value_name: &str,
    value: &str,
    tweak_id: &str,
) -> Result<(), String> {
    backup_registry_value_once(hive, subkey, value_name, tweak_id)?;
    let root = open_hive(hive)?;
    let (key, _) = root
        .create_subkey(subkey)
        .map_err(|e| format!("Sin acceso a {}\\{}: {}", hive, subkey, e))?;
    key.set_value(value_name, &value)
        .map_err(|e| format!("No se pudo escribir {}: {}", value_name, e))
}

fn query_powercfg_ac_value(subgroup: &str, setting: &str) -> Option<u32> {
    // Use /qh so hidden power settings like CPMINCORES are always readable on Windows 10/11
    let out = Command::new("powercfg")
        .args(["/qh", "scheme_current", subgroup, setting])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = decode_windows_oem(&out.stdout);
    // Match the AC ("AC" in EN, "corriente alterna" / "CA" in ES) current setting line
    for line in text.lines() {
        let lower = line.to_lowercase();
        if lower.contains("ac power")
            || lower.contains("corriente alterna")
            || lower.contains(" de ca ")
        {
            if let Some(pos) = lower.rfind("0x") {
                let hex_str = line[pos + 2..].trim();
                if let Ok(val) = u32::from_str_radix(hex_str, 16) {
                    return Some(val);
                }
            }
        }
    }
    None
}

fn set_powercfg_ac_dc(subgroup: &str, setting: &str, ac_val: u32, dc_val: Option<u32>) -> Result<(), String> {
    let ac_str = ac_val.to_string();
    let res = Command::new("powercfg")
        .args(["/setacvalueindex", "scheme_current", subgroup, setting, &ac_str])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("No se pudo ejecutar powercfg: {}", e))?;
    if !res.status.success() {
        return Err("Windows rechazó el ajuste de energía para este esquema.".to_string());
    }
    if let Some(dc) = dc_val {
        let dc_str = dc.to_string();
        let _ = Command::new("powercfg")
            .args(["/setdcvalueindex", "scheme_current", subgroup, setting, &dc_str])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
    let _ = Command::new("powercfg")
        .args(["/setactive", "scheme_current"])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
    Ok(())
}

fn active_nic_subkeys() -> Vec<String> {
    let mut results = Vec::new();
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let base = "SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces";
    if let Ok(interfaces) = hklm.open_subkey_with_flags(base, KEY_READ) {
        for sub_name in interfaces.enum_keys().flatten() {
            let full = format!("{}\\{}", base, sub_name);
            if let Ok(nic) = hklm.open_subkey_with_flags(&full, KEY_READ) {
                let dhcp_ip = nic.get_value::<String, _>("DhcpIPAddress").unwrap_or_default();
                let static_ip = nic
                    .get_value::<Vec<String>, _>("IPAddress")
                    .ok()
                    .and_then(|v| v.into_iter().next())
                    .unwrap_or_default();
                let has_valid_ip = (!dhcp_ip.is_empty() && dhcp_ip != "0.0.0.0")
                    || (!static_ip.is_empty() && static_ip != "0.0.0.0");
                if has_valid_ip {
                    results.push(full);
                }
            }
        }
    }
    results
}

fn check_tweak_status(id: &str) -> bool {
    match id {
        "xbox_game_bar" => {
            let app_cap = read_dword(
                "HKCU",
                "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\GameDVR",
                "AppCaptureEnabled",
            );
            let dvr_en = read_dword("HKCU", "System\\GameConfigStore", "GameDVR_Enabled");
            app_cap == Some(0) && dvr_en == Some(0)
        }
        "windows_game_mode" => {
            let auto = read_dword("HKCU", "Software\\Microsoft\\GameBar", "AutoGameModeEnabled");
            let allow = read_dword("HKCU", "Software\\Microsoft\\GameBar", "AllowAutoGameMode");
            auto == Some(1) || (auto.is_none() && allow == Some(1))
        }
        "hags_gpu_scheduling" => {
            read_dword(
                "HKLM",
                "SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers",
                "HwSchMode",
            ) == Some(2)
        }
        "disable_mpo" => {
            read_dword(
                "HKLM",
                "SOFTWARE\\Microsoft\\Windows\\Dwm",
                "OverlayTestMode",
            ) == Some(5)
        }
        "mmcss_gaming_priority" => {
            let sub = "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games";
            read_dword("HKLM", sub, "GPU Priority") == Some(8)
                && read_dword("HKLM", sub, "Priority") == Some(6)
        }
        "cpu_unpark_cores" => {
            query_powercfg_ac_value(
                "54533251-82be-4824-96c1-47b60b740d00",
                "0cc5b647-c1df-4637-891a-dec35c318583",
            ) == Some(100)
        }
        "win32_priority_separation" => {
            read_dword(
                "HKLM",
                "SYSTEM\\CurrentControlSet\\Control\\PriorityControl",
                "Win32PrioritySeparation",
            ) == Some(0x26)
        }
        "pcie_usb_power_max" => {
            let pcie = query_powercfg_ac_value(
                "501a4d13-42af-4429-9fd1-a8218c268e20",
                "ee12f906-d277-404b-b6da-e5fa1a576df5",
            );
            let usb = query_powercfg_ac_value(
                "2a737441-1930-4402-8d77-b2bebba308a3",
                "48e6b7a6-50f5-4782-a5d4-53bb8f07e226",
            );
            pcie == Some(0) && usb == Some(0)
        }
        "disable_fso" => {
            read_dword("HKCU", "System\\GameConfigStore", "GameDVR_FSEBehaviorMode") == Some(2)
                && read_dword(
                    "HKCU",
                    "System\\GameConfigStore",
                    "GameDVR_HonorUserFSEBehaviorMode",
                ) == Some(1)
        }
        "network_nagle" => {
            let nics = active_nic_subkeys();
            if nics.is_empty() {
                return false;
            }
            nics.iter().all(|sub| {
                read_dword("HKLM", sub, "TCPNoDelay") == Some(1)
                    && read_dword("HKLM", sub, "TcpAckFrequency") == Some(1)
            })
        }
        "network_throttling" => {
            read_dword(
                "HKLM",
                "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile",
                "NetworkThrottlingIndex",
            ) == Some(0xFFFF_FFFF)
        }
        "visual_effects_potato" => {
            read_dword(
                "HKCU",
                "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize",
                "EnableTransparency",
            ) == Some(0)
                && read_string("HKCU", "Control Panel\\Desktop\\WindowMetrics", "MinAnimate")
                    .as_deref()
                    == Some("0")
        }
        "background_apps_disable" => {
            read_dword(
                "HKCU",
                "Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications",
                "GlobalUserDisabled",
            ) == Some(1)
        }
        _ => false,
    }
}

#[tauri::command]
pub fn get_all_tweaks() -> Vec<TweakInfo> {
    vec![
        // GPU
        TweakInfo {
            id: "xbox_game_bar".to_string(),
            category: "gpu".to_string(),
            title: "Desactivar Xbox Game Bar y DVR".to_string(),
            description: "Detiene la grabación oculta y superposición Game Bar que consumen GPU y VRAM en PCs modestos.".to_string(),
            impact_tag: "Alto FPS".to_string(),
            registry_hint: "HKCU\\...\\GameDVR + HKLM\\Policies\\GameDVR".to_string(),
            enabled: check_tweak_status("xbox_game_bar"),
            requires_admin: false,
            requires_reboot: false,
        },
        TweakInfo {
            id: "windows_game_mode".to_string(),
            category: "gpu".to_string(),
            title: "Modo Juego de Windows".to_string(),
            description: "Prioriza los hilos del juego activo y frena Windows Update y notificaciones mientras juegas.".to_string(),
            impact_tag: "Estabilidad".to_string(),
            registry_hint: "HKCU\\Software\\Microsoft\\GameBar".to_string(),
            enabled: check_tweak_status("windows_game_mode"),
            requires_admin: false,
            requires_reboot: false,
        },
        TweakInfo {
            id: "mmcss_gaming_priority".to_string(),
            category: "gpu".to_string(),
            title: "Prioridad MMCSS de GPU y CPU para juegos".to_string(),
            description: "Sube GPU Priority a 8, Priority a 6 y Scheduling Category a High en el planificador multimedia de Windows.".to_string(),
            impact_tag: "Frametimes".to_string(),
            registry_hint: "HKLM\\...\\Multimedia\\SystemProfile\\Tasks\\Games".to_string(),
            enabled: check_tweak_status("mmcss_gaming_priority"),
            requires_admin: true,
            requires_reboot: false,
        },
        TweakInfo {
            id: "hags_gpu_scheduling".to_string(),
            category: "gpu".to_string(),
            title: "Programación de GPU por hardware (HAGS)".to_string(),
            description: "Delega la cola de memoria de vídeo directamente a la gráfica para aliviar CPUs con pocos núcleos.".to_string(),
            impact_tag: "Alivio CPU".to_string(),
            registry_hint: "HKLM\\...\\GraphicsDrivers\\HwSchMode".to_string(),
            enabled: check_tweak_status("hags_gpu_scheduling"),
            requires_admin: true,
            requires_reboot: true,
        },
        TweakInfo {
            id: "disable_mpo".to_string(),
            category: "gpu".to_string(),
            title: "Desactivar MPO (Multi-Plane Overlay)".to_string(),
            description: "Evita micro-tirones, parpadeos y stutter en tarjetas gráficas antiguas o integradas al jugar o usar ventanas en segundo plano.".to_string(),
            impact_tag: "Sin stutter".to_string(),
            registry_hint: "HKLM\\SOFTWARE\\Microsoft\\Windows\\Dwm\\OverlayTestMode".to_string(),
            enabled: check_tweak_status("disable_mpo"),
            requires_admin: true,
            requires_reboot: true,
        },
        // CPU & Power
        TweakInfo {
            id: "cpu_unpark_cores".to_string(),
            category: "cpu".to_string(),
            title: "Desaparcar todos los núcleos de CPU (100 %)".to_string(),
            description: "Evita que Windows duerma núcleos del procesador durante cargas variables, eliminando micro-tirones al girar la cámara.".to_string(),
            impact_tag: "Sin stutters".to_string(),
            registry_hint: "powercfg sub_processor CPMINCORES=100".to_string(),
            enabled: check_tweak_status("cpu_unpark_cores"),
            requires_admin: false,
            requires_reboot: false,
        },
        TweakInfo {
            id: "win32_priority_separation".to_string(),
            category: "cpu".to_string(),
            title: "Prioridad de ventana activa (Win32PrioritySeparation)".to_string(),
            description: "Configura quantum corto y boost en primer plano (0x26) para mejorar la consistencia de FPS y latencia de entrada.".to_string(),
            impact_tag: "Baja latencia".to_string(),
            registry_hint: "HKLM\\...\\PriorityControl\\Win32PrioritySeparation".to_string(),
            enabled: check_tweak_status("win32_priority_separation"),
            requires_admin: true,
            requires_reboot: false,
        },
        TweakInfo {
            id: "pcie_usb_power_max".to_string(),
            category: "cpu".to_string(),
            title: "Desactivar ahorro de energía PCIe y USB".to_string(),
            description: "Desactiva PCIe Link State Power Management y la suspensión selectiva USB para evitar caídas en GPU y ratón.".to_string(),
            impact_tag: "GPU + USB".to_string(),
            registry_hint: "powercfg SUB_PCIEXPRESS ASPM=0 + USB Suspend=0".to_string(),
            enabled: check_tweak_status("pcie_usb_power_max"),
            requires_admin: false,
            requires_reboot: false,
        },
        // Display
        TweakInfo {
            id: "disable_fso".to_string(),
            category: "input".to_string(),
            title: "Desactivar optimizaciones de pantalla completa".to_string(),
            description: "Evita que el compositor DWM intercepte fotogramas en pantalla completa, reduciendo el retraso visual.".to_string(),
            impact_tag: "Input lag".to_string(),
            registry_hint: "HKCU\\System\\GameConfigStore\\GameDVR_FSEBehaviorMode".to_string(),
            enabled: check_tweak_status("disable_fso"),
            requires_admin: false,
            requires_reboot: false,
        },
        // Network
        TweakInfo {
            id: "network_nagle".to_string(),
            category: "network".to_string(),
            title: "Desactivar algoritmo de Nagle (TCPNoDelay)".to_string(),
            description: "Envía cada paquete TCP de juego al instante sin esperar agrupación, reduciendo picos de ping y jitter.".to_string(),
            impact_tag: "Menos ping".to_string(),
            registry_hint: "HKLM\\...\\Tcpip\\Parameters\\Interfaces".to_string(),
            enabled: check_tweak_status("network_nagle"),
            requires_admin: true,
            requires_reboot: true,
        },
        TweakInfo {
            id: "network_throttling".to_string(),
            category: "network".to_string(),
            title: "Eliminar límite de red multimedia".to_string(),
            description: "Fija NetworkThrottlingIndex sin límite (0xFFFFFFFF) y SystemResponsiveness en 0 para máxima prioridad de red.".to_string(),
            impact_tag: "Red directa".to_string(),
            registry_hint: "HKLM\\...\\Multimedia\\SystemProfile".to_string(),
            enabled: check_tweak_status("network_throttling"),
            requires_admin: true,
            requires_reboot: true,
        },
        // Lightweight Windows for Potato PCs
        TweakInfo {
            id: "visual_effects_potato".to_string(),
            category: "windows".to_string(),
            title: "Desactivar transparencias y animaciones de Windows".to_string(),
            description: "Apaga efectos acrílicos/Mica y animaciones de ventanas para ahorrar ciclos de GPU integrada (Intel HD / Vega) y RAM.".to_string(),
            impact_tag: "PC Patata".to_string(),
            registry_hint: "HKCU\\...\\Themes\\Personalize + WindowMetrics".to_string(),
            enabled: check_tweak_status("visual_effects_potato"),
            requires_admin: false,
            requires_reboot: false,
        },
        TweakInfo {
            id: "background_apps_disable".to_string(),
            category: "windows".to_string(),
            title: "Bloquear apps UWP en segundo plano".to_string(),
            description: "Impide que aplicaciones de Microsoft Store se ejecuten ocultas consumiendo RAM y disco mientras juegas.".to_string(),
            impact_tag: "Ahorro RAM".to_string(),
            registry_hint: "HKCU\\...\\BackgroundAccessApplications".to_string(),
            enabled: check_tweak_status("background_apps_disable"),
            requires_admin: false,
            requires_reboot: false,
        },
    ]
}

#[tauri::command]
pub fn apply_tweak(id: String, enable: bool) -> Result<TweakApplyResult, String> {
    let needs_admin = matches!(
        id.as_str(),
        "hags_gpu_scheduling"
            | "disable_mpo"
            | "mmcss_gaming_priority"
            | "win32_priority_separation"
            | "network_nagle"
            | "network_throttling"
    );
    if needs_admin && !is_elevated() {
        return Err(
            "Este ajuste modifica HKLM y requiere permisos de Administrador. Ejecuta XhryzGames como Administrador."
                .to_string(),
        );
    }

    match id.as_str() {
        "xbox_game_bar" => {
            let v = if enable { 0u32 } else { 1u32 };
            write_dword_safe(
                "HKCU",
                "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\GameDVR",
                "AppCaptureEnabled",
                v,
                &id,
            )?;
            write_dword_safe(
                "HKCU",
                "System\\GameConfigStore",
                "GameDVR_Enabled",
                v,
                &id,
            )?;
            if is_elevated() {
                let _ = write_dword_safe(
                    "HKLM",
                    "SOFTWARE\\Policies\\Microsoft\\Windows\\GameDVR",
                    "AllowGameDVR",
                    v,
                    &id,
                );
            }
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "Xbox Game Bar y grabación DVR desactivados."
                } else {
                    "Xbox Game Bar y grabación DVR reactivados."
                }
                .to_string(),
                requires_reboot: false,
            })
        }
        "windows_game_mode" => {
            let v = if enable { 1u32 } else { 0u32 };
            write_dword_safe("HKCU", "Software\\Microsoft\\GameBar", "AllowAutoGameMode", v, &id)?;
            write_dword_safe("HKCU", "Software\\Microsoft\\GameBar", "AutoGameModeEnabled", v, &id)?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "Modo Juego de Windows activado."
                } else {
                    "Modo Juego de Windows desactivado."
                }
                .to_string(),
                requires_reboot: false,
            })
        }
        "mmcss_gaming_priority" => {
            let sub = "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games";
            write_dword_safe("HKLM", sub, "GPU Priority", if enable { 8 } else { 2 }, &id)?;
            write_dword_safe("HKLM", sub, "Priority", if enable { 6 } else { 2 }, &id)?;
            write_string_safe(
                "HKLM",
                sub,
                "Scheduling Category",
                if enable { "High" } else { "Medium" },
                &id,
            )?;
            write_string_safe(
                "HKLM",
                sub,
                "SFIO Priority",
                if enable { "High" } else { "Normal" },
                &id,
            )?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "Prioridad MMCSS de GPU (8) y CPU (Alta) aplicada a juegos."
                } else {
                    "Prioridad MMCSS restaurada a valores estándar."
                }
                .to_string(),
                requires_reboot: false,
            })
        }
        "hags_gpu_scheduling" => {
            let v = if enable { 2u32 } else { 1u32 };
            write_dword_safe(
                "HKLM",
                "SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers",
                "HwSchMode",
                v,
                &id,
            )?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "HAGS activado. Reinicia Windows para que el driver gráfico lo active."
                } else {
                    "HAGS desactivado. Reinicia Windows para aplicar el cambio."
                }
                .to_string(),
                requires_reboot: true,
            })
        }
        "disable_mpo" => {
            if enable {
                write_dword_safe(
                    "HKLM",
                    "SOFTWARE\\Microsoft\\Windows\\Dwm",
                    "OverlayTestMode",
                    5,
                    &id,
                )?;
            } else {
                backup_registry_value_once(
                    "HKLM",
                    "SOFTWARE\\Microsoft\\Windows\\Dwm",
                    "OverlayTestMode",
                    &id,
                )?;
                let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
                if let Ok(key) = hklm.open_subkey_with_flags(
                    "SOFTWARE\\Microsoft\\Windows\\Dwm",
                    KEY_SET_VALUE,
                ) {
                    let _ = key.delete_value("OverlayTestMode");
                }
            }
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "MPO (Multi-Plane Overlay) desactivado. Reinicia Windows para aplicarlo."
                } else {
                    "MPO restaurado a valores predeterminados de Windows."
                }
                .to_string(),
                requires_reboot: true,
            })
        }
        "cpu_unpark_cores" => {
            set_powercfg_ac_dc(
                "54533251-82be-4824-96c1-47b60b740d00",
                "0cc5b647-c1df-4637-891a-dec35c318583",
                if enable { 100 } else { 10 },
                None,
            )?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "100 % de los núcleos de CPU desaparcados en alimentación AC."
                } else {
                    "Aparcado dinámico de núcleos restaurado."
                }
                .to_string(),
                requires_reboot: false,
            })
        }
        "win32_priority_separation" => {
            write_dword_safe(
                "HKLM",
                "SYSTEM\\CurrentControlSet\\Control\\PriorityControl",
                "Win32PrioritySeparation",
                if enable { 0x26 } else { 0x02 },
                &id,
            )?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "Win32PrioritySeparation fijado en 0x26 (frametimes y respuesta en primer plano)."
                } else {
                    "Win32PrioritySeparation restaurado al valor estándar (0x02)."
                }
                .to_string(),
                requires_reboot: false,
            })
        }
        "pcie_usb_power_max" => {
            set_powercfg_ac_dc(
                "501a4d13-42af-4429-9fd1-a8218c268e20",
                "ee12f906-d277-404b-b6da-e5fa1a576df5",
                if enable { 0 } else { 1 },
                None,
            )?;
            set_powercfg_ac_dc(
                "2a737441-1930-4402-8d77-b2bebba308a3",
                "48e6b7a6-50f5-4782-a5d4-53bb8f07e226",
                if enable { 0 } else { 1 },
                None,
            )?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "Ahorro de energía PCIe (ASPM) y suspensión selectiva USB desactivados."
                } else {
                    "Ahorro de energía PCIe y USB restaurados."
                }
                .to_string(),
                requires_reboot: false,
            })
        }
        "disable_fso" => {
            write_dword_safe(
                "HKCU",
                "System\\GameConfigStore",
                "GameDVR_FSEBehaviorMode",
                if enable { 2 } else { 0 },
                &id,
            )?;
            write_dword_safe(
                "HKCU",
                "System\\GameConfigStore",
                "GameDVR_HonorUserFSEBehaviorMode",
                if enable { 1 } else { 0 },
                &id,
            )?;
            write_dword_safe(
                "HKCU",
                "System\\GameConfigStore",
                "GameDVR_DXGIHonorFSEWindowsCompatible",
                if enable { 1 } else { 0 },
                &id,
            )?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "Optimizaciones de pantalla completa desactivadas globalmente."
                } else {
                    "Optimizaciones de pantalla completa restauradas."
                }
                .to_string(),
                requires_reboot: false,
            })
        }
        "network_nagle" => {
            let nics = active_nic_subkeys();
            if nics.is_empty() {
                return Err("No se detectaron adaptadores de red con IP activa.".to_string());
            }
            for sub in &nics {
                write_dword_safe("HKLM", sub, "TCPNoDelay", if enable { 1 } else { 0 }, &id)?;
                write_dword_safe("HKLM", sub, "TcpAckFrequency", if enable { 1 } else { 2 }, &id)?;
            }
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    format!("Algoritmo de Nagle desactivado en {} adaptador(es).", nics.len())
                } else {
                    format!("Algoritmo de Nagle restaurado en {} adaptador(es).", nics.len())
                },
                requires_reboot: true,
            })
        }
        "network_throttling" => {
            let sub = "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile";
            write_dword_safe(
                "HKLM",
                sub,
                "NetworkThrottlingIndex",
                if enable { 0xFFFF_FFFF } else { 10 },
                &id,
            )?;
            write_dword_safe("HKLM", sub, "SystemResponsiveness", if enable { 0 } else { 20 }, &id)?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "Límite de red multimedia desactivado (0xFFFFFFFF)."
                } else {
                    "Límite de red multimedia restaurado."
                }
                .to_string(),
                requires_reboot: true,
            })
        }
        "visual_effects_potato" => {
            write_dword_safe(
                "HKCU",
                "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize",
                "EnableTransparency",
                if enable { 0 } else { 1 },
                &id,
            )?;
            write_string_safe(
                "HKCU",
                "Control Panel\\Desktop\\WindowMetrics",
                "MinAnimate",
                if enable { "0" } else { "1" },
                &id,
            )?;
            write_dword_safe(
                "HKCU",
                "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects",
                "VisualFXSetting",
                if enable { 2 } else { 0 },
                &id,
            )?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "Transparencias y animaciones de escritorio desactivadas para ahorrar GPU y RAM."
                } else {
                    "Efectos visuales estándar de Windows restaurados."
                }
                .to_string(),
                requires_reboot: false,
            })
        }
        "background_apps_disable" => {
            write_dword_safe(
                "HKCU",
                "Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications",
                "GlobalUserDisabled",
                if enable { 1 } else { 0 },
                &id,
            )?;
            write_dword_safe(
                "HKCU",
                "Software\\Microsoft\\Windows\\CurrentVersion\\Search",
                "BackgroundAppGlobalToggle",
                if enable { 0 } else { 1 },
                &id,
            )?;
            Ok(TweakApplyResult {
                id,
                enabled: enable,
                message: if enable {
                    "Aplicaciones UWP en segundo plano bloqueadas."
                } else {
                    "Aplicaciones UWP en segundo plano reactivadas."
                }
                .to_string(),
                requires_reboot: false,
            })
        }
        other => Err(format!("Ajuste desconocido: {}", other)),
    }
}

fn apply_preset_ids(profile_label: &str, ids: &[&str]) -> PotatoPresetResult {
    let all_info = get_all_tweaks();
    let mut applied_count = 0usize;
    let mut skipped_admin = 0usize;
    let mut requires_reboot = false;
    let mut reboot_tweaks = Vec::new();

    for id in ids {
        match apply_tweak((*id).to_string(), true) {
            Ok(res) => {
                applied_count += 1;
                if res.requires_reboot {
                    requires_reboot = true;
                    let title = all_info
                        .iter()
                        .find(|t| t.id == *id)
                        .map(|t| t.title.clone())
                        .unwrap_or_else(|| (*id).to_string());
                    reboot_tweaks.push(title);
                }
            }
            Err(_) => {
                skipped_admin += 1;
            }
        }
    }

    let message = if skipped_admin == 0 {
        format!(
            "{} aplicado: {} optimizaciones activas y respaldadas.{}",
            profile_label,
            applied_count,
            if requires_reboot {
                " Reinicia Windows para activar HAGS, MPO y Red por completo."
            } else {
                ""
            }
        )
    } else {
        format!(
            "Se aplicaron {} optimizaciones ({} omitidas por falta de permisos de Administrador).",
            applied_count, skipped_admin
        )
    };

    PotatoPresetResult {
        applied_count,
        skipped_admin,
        requires_reboot,
        reboot_tweaks,
        message,
    }
}

#[tauri::command]
pub async fn apply_gaming_preset() -> Result<PotatoPresetResult, String> {
    tokio::task::spawn_blocking(|| {
        // 12 competitive low-latency tweaks keeping Windows 11 transparencies & animations intact
        let recommended = [
            "xbox_game_bar",
            "windows_game_mode",
            "mmcss_gaming_priority",
            "hags_gpu_scheduling",
            "disable_mpo",
            "cpu_unpark_cores",
            "win32_priority_separation",
            "pcie_usb_power_max",
            "disable_fso",
            "network_nagle",
            "network_throttling",
            "background_apps_disable",
        ];
        apply_preset_ids("Perfil PC Gaming (Competitivo)", &recommended)
    })
    .await
    .map_err(|e| format!("Error al aplicar el perfil PC Gaming: {}", e))
}

#[tauri::command]
pub async fn apply_potato_preset() -> Result<PotatoPresetResult, String> {
    tokio::task::spawn_blocking(|| {
        let recommended = [
            "xbox_game_bar",
            "windows_game_mode",
            "mmcss_gaming_priority",
            "hags_gpu_scheduling",
            "disable_mpo",
            "cpu_unpark_cores",
            "win32_priority_separation",
            "pcie_usb_power_max",
            "disable_fso",
            "network_nagle",
            "network_throttling",
            "visual_effects_potato",
            "background_apps_disable",
        ];
        apply_preset_ids("Perfil PC Patata (Máximo FPS)", &recommended)
    })
    .await
    .map_err(|e| format!("Error al aplicar el perfil PC Patata: {}", e))
}

#[tauri::command]
pub fn flush_dns_cache() -> Result<String, String> {
    let out = Command::new("ipconfig")
        .args(["/flushdns"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("No se pudo ejecutar ipconfig /flushdns: {}", e))?;

    if out.status.success() {
        Ok("Caché de resolución DNS vaciada correctamente.".to_string())
    } else {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(format!(
            "No se pudo vaciar la caché DNS: {}",
            if err.is_empty() {
                "verifica que el servicio Cliente DNS esté activo."
            } else {
                &err
            }
        ))
    }
}

struct CleanTargetDef {
    id: &'static str,
    name: &'static str,
    description: &'static str,
    paths: Vec<PathBuf>,
}

fn build_clean_targets() -> Vec<CleanTargetDef> {
    let local_app = std::env::var("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_default();
    let user_temp = std::env::temp_dir();

    vec![
        CleanTargetDef {
            id: "user_temp",
            name: "Temporales de usuario",
            description: "Archivos temporales de aplicaciones y descompresión en %TEMP%.",
            paths: vec![user_temp],
        },
        CleanTargetDef {
            id: "windows_temp",
            name: "Temporales de Windows",
            description: "Residuos de instalaciones y registros temporales en C:\\Windows\\Temp.",
            paths: vec![PathBuf::from("C:\\Windows\\Temp")],
        },
        CleanTargetDef {
            id: "directx_cache",
            name: "Caché de shaders DirectX",
            description: "Shaders precompilados de DirectX (se regeneran limpios al abrir juegos).",
            paths: vec![local_app.join("D3DSCache")],
        },
        CleanTargetDef {
            id: "nvidia_cache",
            name: "Caché de shaders NVIDIA",
            description: "Cachés DXCache, GLCache y NV_Cache del controlador NVIDIA.",
            paths: vec![
                local_app.join("NVIDIA").join("DXCache"),
                local_app.join("NVIDIA").join("GLCache"),
                local_app.join("NVIDIA Corporation").join("NV_Cache"),
            ],
        },
        CleanTargetDef {
            id: "amd_cache",
            name: "Caché de shaders AMD",
            description: "Cachés DxCache, GLCache y DxcCache de controladores Radeon.",
            paths: vec![
                local_app.join("AMD").join("DxCache"),
                local_app.join("AMD").join("GLCache"),
                local_app.join("AMD").join("DxcCache"),
            ],
        },
    ]
}

fn dir_stats(path: &Path) -> (u64, usize) {
    let mut bytes = 0u64;
    let mut files = 0usize;
    let Ok(entries) = fs::read_dir(path) else {
        return (0, 0);
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if let Ok(meta) = entry.metadata() {
            if meta.is_file() {
                bytes = bytes.saturating_add(meta.len());
                files += 1;
            } else if meta.is_dir() && !meta.file_type().is_symlink() {
                let (b, f) = dir_stats(&p);
                bytes = bytes.saturating_add(b);
                files += f;
            }
        }
    }
    (bytes, files)
}

fn clean_dir_contents(path: &Path, remove_self: bool) -> (u64, usize, usize) {
    let mut freed = 0u64;
    let mut deleted = 0usize;
    let mut skipped = 0usize;

    let Ok(entries) = fs::read_dir(path) else {
        return (0, 0, 0);
    };

    for entry in entries.flatten() {
        let p = entry.path();
        let Ok(meta) = entry.metadata() else {
            skipped += 1;
            continue;
        };
        if meta.is_file() {
            let len = meta.len();
            match fs::remove_file(&p) {
                Ok(_) => {
                    freed = freed.saturating_add(len);
                    deleted += 1;
                }
                Err(_) => skipped += 1,
            }
        } else if meta.is_dir() && !meta.file_type().is_symlink() {
            let (b, d, s) = clean_dir_contents(&p, true);
            freed = freed.saturating_add(b);
            deleted += d;
            skipped += s;
        }
    }

    if remove_self {
        let _ = fs::remove_dir(path);
    }

    (freed, deleted, skipped)
}

#[tauri::command]
pub async fn scan_junk_files() -> Result<Vec<CleanTargetScan>, String> {
    tokio::task::spawn_blocking(scan_junk_files_sync)
        .await
        .map_err(|e| format!("Error al analizar temporales: {}", e))
}

pub(crate) fn scan_junk_files_sync() -> Vec<CleanTargetScan> {
    const MB: f64 = 1024.0 * 1024.0;
    build_clean_targets()
        .into_iter()
        .map(|def| {
            let mut total_bytes = 0u64;
            let mut total_files = 0usize;
            let mut existing_paths = Vec::new();
            for p in &def.paths {
                if p.exists() && p.is_dir() {
                    existing_paths.push(p.to_string_lossy().to_string());
                    let (b, f) = dir_stats(p);
                    total_bytes = total_bytes.saturating_add(b);
                    total_files += f;
                }
            }
            let available = !existing_paths.is_empty();
            CleanTargetScan {
                id: def.id.to_string(),
                name: def.name.to_string(),
                description: def.description.to_string(),
                paths: existing_paths,
                size_bytes: total_bytes,
                size_mb: ((total_bytes as f64 / MB) * 100.0).round() / 100.0,
                file_count: total_files,
                available,
            }
        })
        .collect()
}

#[tauri::command]
pub async fn clean_junk_files(target_ids: Vec<String>) -> Result<CleanExecutionResult, String> {
    tokio::task::spawn_blocking(move || clean_junk_files_sync(target_ids))
        .await
        .map_err(|e| format!("Error al limpiar temporales: {}", e))
}

fn clean_junk_files_sync(target_ids: Vec<String>) -> CleanExecutionResult {
    const MB: f64 = 1024.0 * 1024.0;
    let defs = build_clean_targets();
    let mut total_bytes = 0u64;
    let mut total_deleted = 0usize;
    let mut total_skipped = 0usize;
    let mut per_target = Vec::new();

    for def in defs {
        if !target_ids.iter().any(|id| id == def.id) {
            continue;
        }
        let mut t_bytes = 0u64;
        let mut t_deleted = 0usize;
        let mut t_skipped = 0usize;

        for p in &def.paths {
            if p.exists() && p.is_dir() {
                let (b, d, s) = clean_dir_contents(p, false);
                t_bytes = t_bytes.saturating_add(b);
                t_deleted += d;
                t_skipped += s;
            }
        }

        total_bytes = total_bytes.saturating_add(t_bytes);
        total_deleted += t_deleted;
        total_skipped += t_skipped;

        per_target.push(TargetCleanSummary {
            id: def.id.to_string(),
            name: def.name.to_string(),
            freed_mb: ((t_bytes as f64 / MB) * 100.0).round() / 100.0,
            deleted_files: t_deleted,
            skipped_files: t_skipped,
        });
    }

    CleanExecutionResult {
        total_freed_bytes: total_bytes,
        total_freed_mb: ((total_bytes as f64 / MB) * 100.0).round() / 100.0,
        files_deleted: total_deleted,
        files_skipped: total_skipped,
        per_target,
    }
}
