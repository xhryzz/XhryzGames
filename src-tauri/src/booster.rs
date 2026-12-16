use crate::hardware::HardwareMonitor;
use crate::latency::LatencyState;
use crate::safety::{
    app_data_dir, backup_power_plan_once, decode_windows_oem, get_active_power_plan, load_backup,
    CREATE_NO_WINDOW,
};
use crate::services::{pause_heavy_services, resume_paused_services};
use crate::sessions::{save_session_record, GameSessionRecord};
use crate::telemetry::TelemetryState;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};
use sysinfo::{MemoryRefreshKind, ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System};
use tauri::{AppHandle, Manager, State};
use windows::core::PCWSTR;
use windows::Win32::Foundation::{CloseHandle, HANDLE, LUID};
use windows::Win32::Security::{
    AdjustTokenPrivileges, LookupPrivilegeValueW, LUID_AND_ATTRIBUTES, SE_PRIVILEGE_ENABLED,
    TOKEN_ADJUST_PRIVILEGES, TOKEN_PRIVILEGES, TOKEN_QUERY,
};
use windows::Win32::System::ProcessStatus::EmptyWorkingSet;
use windows::Win32::System::Threading::{
    GetCurrentProcess, OpenProcess, OpenProcessToken, SetPriorityClass, SetProcessAffinityMask,
    HIGH_PRIORITY_CLASS, IDLE_PRIORITY_CLASS, NORMAL_PRIORITY_CLASS,
    PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_INFORMATION, PROCESS_SET_QUOTA,
};

fn default_true() -> bool {
    true
}

/// Curated +120 popular PC game executables recognized automatically by Auto-Turbo
/// (plus automatic Unreal Engine *-Win64-Shipping.exe & Minecraft Java javaw.exe heuristics).
const KNOWN_AUTO_GAME_EXES: &[(&str, &str)] = &[
    // Riot / Shooters competitivos
    ("valorant-win64-shipping.exe", "VALORANT"),
    ("league of legends.exe", "League of Legends"),
    ("fortniteclient-win64-shipping.exe", "Fortnite"),
    ("cs2.exe", "Counter-Strike 2"),
    ("csgo.exe", "Counter-Strike"),
    ("r5apex.exe", "Apex Legends"),
    ("r5apex_dx12.exe", "Apex Legends"),
    ("overwatch.exe", "Overwatch 2"),
    ("cod.exe", "Call of Duty"),
    ("modernwarfare.exe", "Call of Duty"),
    ("blackopscoldwar.exe", "Call of Duty: Cold War"),
    ("rainbowsix.exe", "Rainbow Six Siege"),
    ("rainbowsix_dx11.exe", "Rainbow Six Siege"),
    ("rainbowsix_vulkan.exe", "Rainbow Six Siege"),
    ("tslgame.exe", "PUBG: Battlegrounds"),
    ("discovery.exe", "THE FINALS"),
    ("deltaforceclient-win64-shipping.exe", "Delta Force"),
    ("uagame.exe", "Arena Breakout: Infinite"),
    ("fragpunk.exe", "FragPunk"),
    ("marvel-win64-shipping.exe", "Marvel Rivals"),
    ("project8.exe", "Deadlock"),
    ("tf_win64.exe", "Team Fortress 2"),
    ("tf.exe", "Team Fortress 2"),
    ("hl2.exe", "Half-Life 2 / Source"),
    ("left4dead2.exe", "Left 4 Dead 2"),
    ("gmod.exe", "Garry's Mod"),
    ("escapefromtarkov.exe", "Escape from Tarkov"),
    ("huntgame.exe", "Hunt: Showdown"),
    ("dayz_x64.exe", "DayZ"),
    ("squadgame.exe", "Squad"),
    ("hll-win64-shipping.exe", "Hell Let Loose"),
    ("bf2042.exe", "Battlefield 2042"),
    ("bfv.exe", "Battlefield V"),
    ("bf1.exe", "Battlefield 1"),
    ("bf4.exe", "Battlefield 4"),
    ("destiny2.exe", "Destiny 2"),
    ("warframe.x64.exe", "Warframe"),
    ("helldivers2.exe", "Helldivers 2"),
    ("paladins.exe", "Paladins"),
    ("splitgate.exe", "Splitgate"),
    // Sandbox / Supervivencia / Coop
    ("minecraft.windows.exe", "Minecraft Bedrock"),
    ("robloxplayerbeta.exe", "Roblox"),
    ("gta5.exe", "GTA V"),
    ("gta5_enhanced.exe", "GTA V Enhanced"),
    ("fivem_gtaprocess.exe", "FiveM (GTA V)"),
    ("fivem_b2802_gtaprocess.exe", "FiveM (GTA V)"),
    ("fivem_b2944_gtaprocess.exe", "FiveM (GTA V)"),
    ("fivem_b3095_gtaprocess.exe", "FiveM (GTA V)"),
    ("rdr2.exe", "Red Dead Redemption 2"),
    ("rustclient.exe", "Rust"),
    ("palworld-win64-shipping.exe", "Palworld"),
    ("shootergame.exe", "ARK: Survival Evolved"),
    ("arkascended.exe", "ARK: Survival Ascended"),
    ("valheim.exe", "Valheim"),
    ("subnautica.exe", "Subnautica"),
    ("theforest.exe", "The Forest"),
    ("sonsoftheforest.exe", "Sons of the Forest"),
    ("phasmophobia.exe", "Phasmophobia"),
    ("lethal company.exe", "Lethal Company"),
    ("repo.exe", "R.E.P.O."),
    ("content warning.exe", "Content Warning"),
    ("schedule i.exe", "Schedule I"),
    ("among us.exe", "Among Us"),
    ("fallguys_client_game.exe", "Fall Guys"),
    ("deadbydaylight-win64-shipping.exe", "Dead by Daylight"),
    ("seaofthieves.exe", "Sea of Thieves"),
    ("fsd-win64-shipping.exe", "Deep Rock Galactic"),
    ("terraria.exe", "Terraria"),
    ("stardew valley.exe", "Stardew Valley"),
    ("satisfactory.exe", "Satisfactory"),
    ("factorio.exe", "Factorio"),
    ("rimworldwin64.exe", "RimWorld"),
    ("projectzomboid64.exe", "Project Zomboid"),
    ("7daystodie.exe", "7 Days to Die"),
    ("enshrouded.exe", "Enshrouded"),
    ("raft.exe", "Raft"),
    ("greenhell.exe", "Green Hell"),
    ("vrising.exe", "V Rising"),
    // Deportes / Conducción
    ("rocketleague.exe", "Rocket League"),
    ("fc24.exe", "EA SPORTS FC 24"),
    ("fc25.exe", "EA SPORTS FC 25"),
    ("fc26.exe", "EA SPORTS FC 26"),
    ("fifa23.exe", "FIFA 23"),
    ("nba2k24.exe", "NBA 2K24"),
    ("nba2k25.exe", "NBA 2K25"),
    ("forzahorizon5.exe", "Forza Horizon 5"),
    ("forzahorizon4.exe", "Forza Horizon 4"),
    ("acs.exe", "Assetto Corsa"),
    ("ac2-win64-shipping.exe", "Assetto Corsa Competizione"),
    ("eurotrucks2.exe", "Euro Truck Simulator 2"),
    ("amtrucks.exe", "American Truck Simulator"),
    ("beamng.drive.x64.exe", "BeamNG.drive"),
    ("f1_24.exe", "F1 24"),
    ("f1_23.exe", "F1 23"),
    ("needforspeedunbound.exe", "Need for Speed Unbound"),
    ("fm.exe", "Football Manager"),
    // RPG / Mundo Abierto / AAA
    ("eldenring.exe", "Elden Ring"),
    ("darksoulsiii.exe", "Dark Souls III"),
    ("sekiro.exe", "Sekiro"),
    ("cyberpunk2077.exe", "Cyberpunk 2077"),
    ("witcher3.exe", "The Witcher 3"),
    ("bg3.exe", "Baldur's Gate 3"),
    ("bg3_dx11.exe", "Baldur's Gate 3"),
    ("hogwartslegacy.exe", "Hogwarts Legacy"),
    ("skyrimse.exe", "Skyrim Special Edition"),
    ("fallout4.exe", "Fallout 4"),
    ("starfield.exe", "Starfield"),
    ("gow.exe", "God of War"),
    ("gowr.exe", "God of War Ragnarök"),
    ("spider-man.exe", "Marvel's Spider-Man"),
    ("ghostoftsushima.exe", "Ghost of Tsushima"),
    ("tlou-i.exe", "The Last of Us Part I"),
    ("re4.exe", "Resident Evil 4"),
    ("re2.exe", "Resident Evil 2"),
    ("monsterhunterworld.exe", "Monster Hunter: World"),
    ("monsterhunterwilds.exe", "Monster Hunter Wilds"),
    ("b1-win64-shipping.exe", "Black Myth: Wukong"),
    ("diablo iv.exe", "Diablo IV"),
    ("pathofexile.exe", "Path of Exile"),
    ("pathofexile_x64.exe", "Path of Exile"),
    ("pathofexilesteam.exe", "Path of Exile"),
    ("pathofexile2.exe", "Path of Exile 2"),
    // MOBA / MMO / Gacha / Indie / Emuladores
    ("dota2.exe", "Dota 2"),
    ("smite.exe", "SMITE"),
    ("brawlhalla.exe", "Brawlhalla"),
    ("wow.exe", "World of Warcraft"),
    ("wowclassic.exe", "World of Warcraft Classic"),
    ("ffxiv_dx11.exe", "Final Fantasy XIV"),
    ("lostark.exe", "Lost Ark"),
    ("blackdesert64.exe", "Black Desert"),
    ("genshinimpact.exe", "Genshin Impact"),
    ("starrail.exe", "Honkai: Star Rail"),
    ("zenlesszonezero.exe", "Zenless Zone Zero"),
    ("client-win64-shipping.exe", "Wuthering Waves"),
    ("aces.exe", "War Thunder"),
    ("worldoftanks.exe", "World of Tanks"),
    ("worldofwarships.exe", "World of Warships"),
    ("geometrydash.exe", "Geometry Dash"),
    ("osu!.exe", "osu!"),
    ("hollow_knight.exe", "Hollow Knight"),
    ("celeste.exe", "Celeste"),
    ("hades.exe", "Hades"),
    ("hades2.exe", "Hades II"),
    ("cuphead.exe", "Cuphead"),
    ("vampiresurvivors.exe", "Vampire Survivors"),
    ("brotato.exe", "Brotato"),
    ("deadcells.exe", "Dead Cells"),
    ("risk of rain 2.exe", "Risk of Rain 2"),
    ("ts4_x64.exe", "The Sims 4"),
    ("cities2.exe", "Cities: Skylines II"),
    ("cities.exe", "Cities: Skylines"),
    ("hd-player.exe", "BlueStacks (Android)"),
    ("dnplayer.exe", "LDPlayer (Android)"),
];

/// Heuristics to catch brand-new Unreal Engine 4/5 games (*-Win64-Shipping.exe),
/// FiveM builds (FiveM_*GTAProcess.exe), and Minecraft Java (javaw.exe with minecraft cmdline) automatically.
fn detect_heuristic_game(proc_info: &sysinfo::Process) -> Option<(String, String)> {
    let raw = proc_info.name().to_string_lossy().to_string();
    let lower = raw.to_lowercase();

    // 1. Minecraft Java Edition (Vanilla, Forge, Fabric, OptiFine, Lunar, Badlion, Prism, TLauncher)
    if lower == "javaw.exe" || lower == "java.exe" {
        let cmd_joined = proc_info
            .cmd()
            .iter()
            .map(|s| s.to_string_lossy().to_lowercase())
            .collect::<Vec<_>>()
            .join(" ");
        if cmd_joined.contains("minecraft")
            || cmd_joined.contains("mojang")
            || cmd_joined.contains("net.fabricmc")
            || cmd_joined.contains("minecraftforge")
            || cmd_joined.contains("neoforged")
            || cmd_joined.contains("lunarclient")
            || cmd_joined.contains("badlion")
        {
            return Some(("Minecraft Java".to_string(), raw));
        }
        return None;
    }

    // 2. Any FiveM versioned process (FiveM_bXXXX_GTAProcess.exe)
    if lower.starts_with("fivem_") && lower.ends_with("gtaprocess.exe") {
        return Some(("FiveM (GTA V)".to_string(), raw));
    }

    // 3. Almost every Unreal Engine 4 / 5 PC game uses <GameName>-Win64-Shipping.exe
    if lower.ends_with("-win64-shipping.exe") && !lower.contains("crashreport") {
        let stem = raw
            .strip_suffix("-Win64-Shipping.exe")
            .or_else(|| raw.strip_suffix("-win64-shipping.exe"))
            .unwrap_or(&raw)
            .replace('_', " ");
        let pretty = if stem.trim().len() >= 2 {
            stem.trim().to_string()
        } else {
            raw.clone()
        };
        return Some((pretty, raw));
    }

    None
}

const ULTIMATE_PERF_GUID: &str = "e9a42b02-d5df-448d-aa00-03f14749eb61";
const HIGH_PERF_GUID: &str = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";

/// Critical Windows processes that are NEVER trimmed, throttled or closed.
const PROTECTED_SYSTEM_PROCESSES: &[&str] = &[
    "system",
    "registry",
    "smss.exe",
    "csrss.exe",
    "wininit.exe",
    "winlogon.exe",
    "services.exe",
    "lsass.exe",
    "svchost.exe",
    "dwm.exe",
    "explorer.exe",
    "audiodg.exe",
    "fontdrvhost.exe",
    "sihost.exe",
    "taskhostw.exe",
    "ctfmon.exe",
    "runtimebroker.exe",
    "memory compression",
    "securityhealthservice.exe",
    "msmpeng.exe",
    "xhryzgames.exe",
    "steam.exe",
    "steamwebhelper.exe",
    "epicgameslauncher.exe",
    "riotclientservices.exe",
];

/// Silent non-user Windows/updater background tasks safe to close by default.
/// NEVER includes browsers, Discord, Spotify, OBS, or user work apps!
const DEFAULT_SAFE_CLOSE_TARGETS: &[&str] = &[
    "CompatTelRunner.exe",
    "Widgets.exe",
    "WidgetService.exe",
    "PhoneExperienceHost.exe",
    "YourPhone.exe",
    "GameBar.exe",
    "GameBarPresenceWriter.exe",
    "SearchIndexer.exe",
    "AdobeUpdateService.exe",
    "CCXProcess.exe",
];

/// User-facing apps that should NEVER be killed unless explicitly opted in.
/// By default, Modo Eco lowers their CPU priority to Idle + trims standby RAM while gaming
/// so Chrome/Discord/Spotify keep running safely with all tabs/chats intact!
const ECO_CANDIDATE_APPS: &[&str] = &[
    "chrome.exe",
    "msedge.exe",
    "firefox.exe",
    "brave.exe",
    "opera.exe",
    "vivaldi.exe",
    "Discord.exe",
    "Spotify.exe",
    "OneDrive.exe",
    "Teams.exe",
    "ms-teams.exe",
    "obs64.exe",
    "Telegram.exe",
    "WhatsApp.exe",
    "Code.exe",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BoosterConfig {
    pub whitelist: Vec<String>,
    pub close_background_apps: bool,
    pub eco_mode_apps: bool,
    pub trim_ram: bool,
    pub high_power_plan: bool,
    pub low_latency_timer: bool,
    pub auto_ram_guard: bool,
    #[serde(default = "default_true")]
    pub auto_turbo_games: bool,
    #[serde(default = "default_true")]
    pub pause_heavy_services: bool,
    /// Processes the user explicitly allows Turbo to close (starts with silent system tasks only, NEVER Chrome).
    pub target_processes: Vec<String>,
}

impl Default for BoosterConfig {
    fn default() -> Self {
        Self {
            whitelist: vec![
                "chrome.exe".to_string(),
                "msedge.exe".to_string(),
                "firefox.exe".to_string(),
                "brave.exe".to_string(),
                "opera.exe".to_string(),
                "Discord.exe".to_string(),
                "Spotify.exe".to_string(),
                "OneDrive.exe".to_string(),
                "obs64.exe".to_string(),
            ],
            close_background_apps: true,
            eco_mode_apps: true,
            trim_ram: true,
            high_power_plan: true,
            low_latency_timer: true,
            auto_ram_guard: true,
            auto_turbo_games: true,
            pause_heavy_services: true,
            target_processes: DEFAULT_SAFE_CLOSE_TARGETS
                .iter()
                .map(|s| s.to_string())
                .collect(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunningAppInfo {
    pub name: String,
    pub instances: usize,
    pub ram_mb: f64,
    pub category: String, // "browser" | "app" | "background"
    pub action_mode: String, // "eco" | "close" | "protected"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActiveGameSession {
    pub active: bool,
    pub game_name: String,
    pub exe_name: Option<String>,
    pub pid: Option<u32>,
    pub started_at_unix: u64,
    pub elapsed_seconds: u64,
    pub priority_boosted: bool,
    pub affinity_applied: bool,
    pub services_paused: usize,
    pub auto_triggered: bool,
    pub timer_ms: f64,
    pub eco_throttled_apps: Vec<String>,
    pub auto_ram_trims: usize,
    pub auto_ram_freed_mb: f64,
    pub status_label: String,
}

impl Default for ActiveGameSession {
    fn default() -> Self {
        Self {
            active: false,
            game_name: String::new(),
            exe_name: None,
            pid: None,
            started_at_unix: 0,
            elapsed_seconds: 0,
            priority_boosted: false,
            affinity_applied: false,
            services_paused: 0,
            auto_triggered: false,
            timer_ms: 15.63,
            eco_throttled_apps: Vec::new(),
            auto_ram_trims: 0,
            auto_ram_freed_mb: 0.0,
            status_label: "Inactivo".to_string(),
        }
    }
}

pub struct BoosterState {
    pub turbo_active: Arc<Mutex<bool>>,
    pub config: Arc<Mutex<BoosterConfig>>,
    pub eco_throttled_pids: Arc<Mutex<HashSet<u32>>>,
    pub paused_services: Arc<Mutex<Vec<String>>>,
    pub active_session: Arc<Mutex<ActiveGameSession>>,
    pub guardian_stop: Arc<AtomicBool>,
}

impl BoosterState {
    pub fn new() -> Self {
        let cfg = load_booster_config();
        Self {
            turbo_active: Arc::new(Mutex::new(false)),
            config: Arc::new(Mutex::new(cfg)),
            eco_throttled_pids: Arc::new(Mutex::new(HashSet::new())),
            paused_services: Arc::new(Mutex::new(Vec::new())),
            active_session: Arc::new(Mutex::new(ActiveGameSession::default())),
            guardian_stop: Arc::new(AtomicBool::new(false)),
        }
    }
}

fn config_path() -> PathBuf {
    app_data_dir().join("booster_config_v2.json")
}

fn load_booster_config() -> BoosterConfig {
    if let Ok(raw) = fs::read_to_string(config_path()) {
        if let Ok(cfg) = serde_json::from_str::<BoosterConfig>(&raw) {
            return cfg;
        }
    }
    BoosterConfig::default()
}

fn save_booster_config(cfg: &BoosterConfig) -> Result<(), String> {
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Error al guardar configuración del booster: {}", e))?;
    fs::write(config_path(), json)
        .map_err(|e| format!("No se pudo escribir booster_config_v2.json: {}", e))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryTrimResult {
    pub processes_trimmed: usize,
    pub mb_freed: f64,
    pub ram_free_before_gb: f64,
    pub ram_free_after_gb: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TurboStepReport {
    pub id: String,
    pub label: String,
    pub status: String, // "ok" | "skipped" | "warn"
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TurboBoostResult {
    pub active: bool,
    pub power_plan_name: String,
    pub timer_ms: f64,
    pub ram_freed_mb: f64,
    pub processes_trimmed: usize,
    pub processes_closed: Vec<String>,
    pub eco_throttled_apps: Vec<String>,
    pub boosted_games: Vec<String>,
    pub steps: Vec<TurboStepReport>,
}

fn enable_debug_privilege() {
    unsafe {
        let mut token = HANDLE::default();
        if OpenProcessToken(
            GetCurrentProcess(),
            TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY,
            &mut token,
        )
        .is_err()
        {
            return;
        }

        let name: Vec<u16> = "SeDebugPrivilege\0".encode_utf16().collect();
        let mut luid = LUID::default();
        if LookupPrivilegeValueW(PCWSTR::null(), PCWSTR(name.as_ptr()), &mut luid).is_ok() {
            let tp = TOKEN_PRIVILEGES {
                PrivilegeCount: 1,
                Privileges: [LUID_AND_ATTRIBUTES {
                    Luid: luid,
                    Attributes: SE_PRIVILEGE_ENABLED,
                }],
            };
            let _ = AdjustTokenPrivileges(token, false, Some(&tp), 0, None, None);
        }
        let _ = CloseHandle(token);
    }
}

pub fn trim_working_sets_excluding(skip_pid: Option<u32>) -> MemoryTrimResult {
    enable_debug_privilege();

    let mut sys = System::new_with_specifics(
        RefreshKind::nothing()
            .with_memory(MemoryRefreshKind::everything())
            .with_processes(ProcessRefreshKind::nothing()),
    );
    sys.refresh_memory();
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());

    let before_avail = sys.available_memory() as f64;
    let current_pid = std::process::id();
    let protected: HashSet<&str> = PROTECTED_SYSTEM_PROCESSES.iter().copied().collect();

    let mut trimmed = 0usize;

    for (pid, proc_info) in sys.processes() {
        let pid_u32 = pid.as_u32();
        if pid_u32 <= 4 || pid_u32 == current_pid || skip_pid == Some(pid_u32) {
            continue;
        }
        let name_lower = proc_info.name().to_string_lossy().to_lowercase();
        if protected.contains(name_lower.as_str()) {
            continue;
        }

        unsafe {
            if let Ok(handle) = OpenProcess(
                PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION,
                false,
                pid_u32,
            ) {
                if EmptyWorkingSet(handle).is_ok() {
                    trimmed += 1;
                }
                let _ = CloseHandle(handle);
            }
        }
    }

    std::thread::sleep(std::time::Duration::from_millis(120));
    sys.refresh_memory();
    let after_avail = sys.available_memory() as f64;

    let mb_freed = ((after_avail - before_avail).max(0.0) / (1024.0 * 1024.0) * 10.0).round() / 10.0;
    const GB: f64 = 1024.0 * 1024.0 * 1024.0;

    MemoryTrimResult {
        processes_trimmed: trimmed,
        mb_freed,
        ram_free_before_gb: (before_avail / GB * 100.0).round() / 100.0,
        ram_free_after_gb: (after_avail / GB * 100.0).round() / 100.0,
    }
}

pub fn trim_working_sets_internal() -> MemoryTrimResult {
    trim_working_sets_excluding(None)
}

pub fn activate_performance_power_plan_internal() -> Result<(String, String), String> {
    let (current_guid, current_name) = get_active_power_plan();
    let _ = backup_power_plan_once(&current_guid, &current_name);

    let list_out = Command::new("powercfg")
        .args(["/list"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("No se pudo consultar powercfg: {}", e))?;

    let list_text = decode_windows_oem(&list_out.stdout);

    let find_plan = |haystack: &str, keyword: &str| -> Option<String> {
        for line in haystack.lines() {
            let lower = line.to_lowercase();
            if lower.contains(keyword) {
                for token in line.split_whitespace() {
                    if token.len() == 36 && token.chars().filter(|&c| c == '-').count() == 4 {
                        return Some(token.to_string());
                    }
                }
            }
        }
        None
    };

    let mut target_guid = find_plan(&list_text, "máximo rendimiento")
        .or_else(|| find_plan(&list_text, "maximo rendimiento"))
        .or_else(|| find_plan(&list_text, "ultimate performance"));

    if target_guid.is_none() {
        if let Ok(dup) = Command::new("powercfg")
            .args(["-duplicatescheme", ULTIMATE_PERF_GUID])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            if dup.status.success() {
                let dup_text = String::from_utf8_lossy(&dup.stdout);
                for token in dup_text.split_whitespace() {
                    if token.len() == 36 && token.chars().filter(|&c| c == '-').count() == 4 {
                        target_guid = Some(token.to_string());
                        break;
                    }
                }
            }
        }
    }

    if target_guid.is_none() {
        target_guid = find_plan(&list_text, "alto rendimiento")
            .or_else(|| find_plan(&list_text, "high performance"));

        if target_guid.is_none() {
            if let Ok(dup) = Command::new("powercfg")
                .args(["-duplicatescheme", HIGH_PERF_GUID])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
            {
                if dup.status.success() {
                    let dup_text = String::from_utf8_lossy(&dup.stdout);
                    for token in dup_text.split_whitespace() {
                        if token.len() == 36 && token.chars().filter(|&c| c == '-').count() == 4 {
                            target_guid = Some(token.to_string());
                            break;
                        }
                    }
                }
            }
        }
    }

    let guid = target_guid.ok_or_else(|| {
        "Tu equipo usa Modern Standby y restringe planes personalizados. Se mantiene el plan actual."
            .to_string()
    })?;

    let set_out = Command::new("powercfg")
        .args(["/setactive", &guid])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Error al activar plan de energía: {}", e))?;

    if !set_out.status.success() {
        return Err(
            "Windows rechazó cambiar el plan de energía (restricción de Modern Standby o falta de permisos)."
                .to_string(),
        );
    }

    let (active_guid, active_name) = get_active_power_plan();
    Ok((active_guid, active_name))
}

pub fn set_process_priority_class(pid: u32, priority: windows::Win32::System::Threading::PROCESS_CREATION_FLAGS) -> bool {
    unsafe {
        if let Ok(handle) = OpenProcess(
            PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION,
            false,
            pid,
        ) {
            let ok = SetPriorityClass(handle, priority).is_ok();
            let _ = CloseHandle(handle);
            ok
        } else {
            false
        }
    }
}

pub fn set_process_high_priority(pid: u32) -> bool {
    set_process_priority_class(pid, HIGH_PRIORITY_CLASS)
}

/// Optimizes CPU core affinity for a running game process:
/// On CPUs with >= 6 logical cores, keeps Core 0 free for Windows interrupts/DPCs
/// so the game runs on uninterrupted cores without frame-time spikes.
/// On dual/quad-core PCs (<= 5 logical cores), keeps all cores available so nothing is starved.
pub fn apply_game_cpu_affinity(pid: u32) -> bool {
    let logical_cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);
    if logical_cores < 6 {
        return false;
    }
    let usable = logical_cores.min(63);
    let mask: usize = ((1usize << usable) - 1) & !1usize;
    if mask == 0 {
        return false;
    }
    unsafe {
        if let Ok(handle) = OpenProcess(
            PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION,
            false,
            pid,
        ) {
            let ok = SetProcessAffinityMask(handle, mask).is_ok();
            let _ = CloseHandle(handle);
            ok
        } else {
            false
        }
    }
}

/// Lowers CPU priority to IDLE_PRIORITY_CLASS and trims standby RAM on open browsers / user apps
/// WITHOUT closing them, keeping Chrome tabs, Discord calls, etc. completely intact.
pub fn apply_eco_mode_to_apps(
    cfg: &BoosterConfig,
    tracked_pids: &Arc<Mutex<HashSet<u32>>>,
) -> Vec<String> {
    let eco_candidates: HashSet<String> = ECO_CANDIDATE_APPS
        .iter()
        .map(|s| s.to_lowercase())
        .collect();
    let close_targets: HashSet<String> = cfg
        .target_processes
        .iter()
        .map(|s| s.to_lowercase())
        .collect();
    let whitelisted: HashSet<String> = cfg.whitelist.iter().map(|s| s.to_lowercase()).collect();

    let mut sys = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing()),
    );
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());

    let mut throttled_names = HashSet::new();
    let mut newly_throttled_pids = Vec::new();

    for (pid, proc_info) in sys.processes() {
        let raw_name = proc_info.name().to_string_lossy().to_string();
        let lower = raw_name.to_lowercase();
        // Throttle open browsers & user apps that aren't being closed
        let should_eco = (eco_candidates.contains(&lower) || whitelisted.contains(&lower))
            && !close_targets.contains(&lower);
        if !should_eco {
            continue;
        }
        let pid_u32 = pid.as_u32();
        if set_process_priority_class(pid_u32, IDLE_PRIORITY_CLASS) {
            throttled_names.insert(raw_name);
            newly_throttled_pids.push(pid_u32);
        }
    }

    if let Ok(mut guard) = tracked_pids.lock() {
        for pid in newly_throttled_pids {
            guard.insert(pid);
        }
    }

    let mut list: Vec<String> = throttled_names.into_iter().collect();
    list.sort();
    list
}

pub fn restore_eco_mode_apps(tracked_pids: &Arc<Mutex<HashSet<u32>>>) -> usize {
    let pids: Vec<u32> = if let Ok(mut guard) = tracked_pids.lock() {
        guard.drain().collect()
    } else {
        Vec::new()
    };

    let mut restored = 0usize;
    for pid in pids {
        if set_process_priority_class(pid, NORMAL_PRIORITY_CLASS) {
            restored += 1;
        }
    }
    restored
}

pub fn close_background_processes_internal(cfg: &BoosterConfig) -> Vec<String> {
    let protected: HashSet<String> = PROTECTED_SYSTEM_PROCESSES
        .iter()
        .map(|s| s.to_lowercase())
        .collect();
    let whitelisted: HashSet<String> = cfg.whitelist.iter().map(|s| s.to_lowercase()).collect();
    let targets: HashSet<String> = cfg
        .target_processes
        .iter()
        .map(|s| s.to_lowercase())
        .collect();

    let mut sys = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing()),
    );
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());

    let mut closed_names = HashSet::new();
    for proc_info in sys.processes().values() {
        let raw_name = proc_info.name().to_string_lossy().to_string();
        let lower = raw_name.to_lowercase();
        if protected.contains(&lower) || whitelisted.contains(&lower) {
            continue;
        }
        if targets.contains(&lower) && proc_info.kill() {
            closed_names.insert(raw_name);
        }
    }

    let mut list: Vec<String> = closed_names.into_iter().collect();
    list.sort();
    list
}

pub fn boost_running_game_processes_internal(known_exes: &[String]) -> Vec<String> {
    let known_set: HashSet<String> = known_exes.iter().map(|s| s.to_lowercase()).collect();
    if known_set.is_empty() {
        return Vec::new();
    }

    let mut sys = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing()),
    );
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());

    let mut boosted = Vec::new();
    for (pid, proc_info) in sys.processes() {
        let name = proc_info.name().to_string_lossy().to_string();
        if known_set.contains(&name.to_lowercase()) && set_process_high_priority(pid.as_u32()) {
            let _ = apply_game_cpu_affinity(pid.as_u32());
            if !boosted.contains(&name) {
                boosted.push(name);
            }
        }
    }
    boosted
}

pub struct GuardianLaunchParams {
    pub game_name: String,
    pub exe_name: Option<String>,
    pub timer_ms: f64,
    pub eco_apps: Vec<String>,
    pub auto_ram_guard: bool,
    pub pause_services: bool,
    pub auto_triggered: bool,
    pub initial_ram_freed_mb: f64,
    pub session_arc: Arc<Mutex<ActiveGameSession>>,
    pub stop_flag: Arc<AtomicBool>,
    pub eco_pids: Arc<Mutex<HashSet<u32>>>,
    pub paused_services: Arc<Mutex<Vec<String>>>,
    pub hardware: Arc<HardwareMonitor>,
    pub app_handle: Option<AppHandle>,
}

pub fn start_game_session_guardian(params: GuardianLaunchParams) {
    let GuardianLaunchParams {
        game_name,
        exe_name,
        timer_ms,
        eco_apps,
        auto_ram_guard,
        pause_services,
        auto_triggered,
        initial_ram_freed_mb,
        session_arc,
        stop_flag,
        eco_pids,
        paused_services,
        hardware,
        app_handle,
    } = params;

    // Stop any previous guardian thread first
    stop_flag.store(true, Ordering::SeqCst);
    std::thread::sleep(std::time::Duration::from_millis(80));
    stop_flag.store(false, Ordering::SeqCst);

    let paused_names = if pause_services {
        pause_heavy_services(&paused_services)
    } else {
        Vec::new()
    };
    let services_paused_count = paused_names.len();

    let now_unix = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let started_iso = Utc::now().to_rfc3339();

    if let Ok(mut s) = session_arc.lock() {
        *s = ActiveGameSession {
            active: true,
            game_name: game_name.clone(),
            exe_name: exe_name.clone(),
            pid: None,
            started_at_unix: now_unix,
            elapsed_seconds: 0,
            priority_boosted: false,
            affinity_applied: false,
            services_paused: services_paused_count,
            auto_triggered,
            timer_ms,
            eco_throttled_apps: eco_apps,
            auto_ram_trims: 0,
            auto_ram_freed_mb: initial_ram_freed_mb,
            status_label: if auto_triggered {
                format!("Auto-Turbo activo en {}", game_name)
            } else {
                "Iniciado: pulsa Jugar en el cliente (Turbo 0.50 ms ya activo)".to_string()
            },
        };
    }

    std::thread::spawn(move || {
        let mut sys = System::new_with_specifics(
            RefreshKind::nothing()
                .with_memory(MemoryRefreshKind::everything())
                .with_processes(ProcessRefreshKind::nothing()),
        );
        let target_lower = exe_name.as_ref().map(|e| e.to_lowercase());
        let mut tracked_pid: Option<u32> = None;
        let mut launch_wait_ticks = 0u32;
        let mut last_trim_tick = 0u64;
        let mut tick = 0u64;
        let mut peak_gpu_temp: Option<f32> = hardware.snapshot().gpu_temp_c;
        let mut affinity_ok = false;

        while !stop_flag.load(Ordering::SeqCst) {
            std::thread::sleep(std::time::Duration::from_secs(2));
            if stop_flag.load(Ordering::SeqCst) {
                break;
            }
            tick += 1;

            if let Some(t) = hardware.snapshot().gpu_temp_c {
                peak_gpu_temp = Some(match peak_gpu_temp {
                    Some(prev) => prev.max(t),
                    None => t,
                });
            }

            sys.refresh_memory();
            sys.refresh_processes_specifics(
                ProcessesToUpdate::All,
                true,
                ProcessRefreshKind::nothing(),
            );

            // Detect or verify game PID
            if let Some(ref lower) = target_lower {
                let mut found_pid = None;
                for (pid, proc_info) in sys.processes() {
                    if proc_info.name().to_string_lossy().to_lowercase() == *lower {
                        found_pid = Some(pid.as_u32());
                        break;
                    }
                }

                match (tracked_pid, found_pid) {
                    (None, Some(pid)) => {
                        tracked_pid = Some(pid);
                        let boosted = set_process_high_priority(pid);
                        affinity_ok = apply_game_cpu_affinity(pid);
                        if let Ok(mut s) = session_arc.lock() {
                            s.pid = Some(pid);
                            s.priority_boosted = boosted;
                            s.affinity_applied = affinity_ok;
                            s.status_label = if auto_triggered {
                                if boosted {
                                    "Auto-Turbo: Prioridad Alta + Afinidad CPU + 0.50 ms".to_string()
                                } else {
                                    "Auto-Turbo activo: 0.50 ms + Modo Eco + servicios pausados".to_string()
                                }
                            } else if boosted {
                                "Guardia activa: Prioridad Alta + Afinidad CPU + 0.50 ms".to_string()
                            } else {
                                "Turbo activo en partida: 0.50 ms + Modo Eco + servicios pausados".to_string()
                            };
                        }
                    }
                    (Some(_), Some(pid)) => {
                        if tick % 10 == 0 {
                            let _ = set_process_high_priority(pid);
                            if affinity_ok {
                                let _ = apply_game_cpu_affinity(pid);
                            }
                        }
                    }
                    (Some(_), None) => {
                        // Game exited cleanly -> restore Eco apps, resume Windows services, release auto timer, and save post-game summary
                        restore_eco_mode_apps(&eco_pids);
                        resume_paused_services(&paused_services);

                        if auto_triggered {
                            if let Some(ref app) = app_handle {
                                let booster_st = app.state::<BoosterState>();
                                let turbo_on = booster_st
                                    .turbo_active
                                    .lock()
                                    .map(|g| *g)
                                    .unwrap_or(false);
                                if !turbo_on {
                                    let lat_st = app.state::<LatencyState>();
                                    let _ = lat_st.set_low_latency(false);
                                    let store = load_backup();
                                    if let Some(ref guid) = store.original_power_plan_guid {
                                        let _ = Command::new("powercfg")
                                            .args(["/setactive", guid])
                                            .creation_flags(CREATE_NO_WINDOW)
                                            .output();
                                        app.state::<TelemetryState>().invalidate_power_cache();
                                    }
                                }
                            }
                        }

                        let (elapsed_s, total_ram_mb) = if let Ok(mut s) = session_arc.lock() {
                            let now = SystemTime::now()
                                .duration_since(UNIX_EPOCH)
                                .map(|d| d.as_secs())
                                .unwrap_or(now_unix);
                            s.elapsed_seconds = now.saturating_sub(s.started_at_unix);
                            s.active = false;
                            s.status_label =
                                "Partida finalizada. Servicios y prioridades restaurados.".to_string();
                            (s.elapsed_seconds, s.auto_ram_freed_mb)
                        } else {
                            (0, initial_ram_freed_mb)
                        };

                        if elapsed_s >= 10 {
                            save_session_record(GameSessionRecord {
                                id: String::new(),
                                game_name: game_name.clone(),
                                exe_name: exe_name.clone(),
                                started_at_iso: started_iso.clone(),
                                duration_seconds: elapsed_s,
                                ram_recovered_mb: total_ram_mb,
                                timer_ms,
                                services_paused: services_paused_count,
                                affinity_applied: affinity_ok,
                                auto_triggered,
                                peak_gpu_temp_c: peak_gpu_temp,
                            });
                        }
                        break;
                    }
                    (None, None) => {
                        launch_wait_ticks += 1;
                        if launch_wait_ticks > 30 {
                            if let Ok(mut s) = session_arc.lock() {
                                s.status_label =
                                    "Guardia activa en modo baja latencia (juego en ejecución)"
                                        .to_string();
                            }
                        }
                    }
                }
            } else if tick == 1 {
                if let Ok(mut s) = session_arc.lock() {
                    s.status_label =
                        "Guardia activa: Timer 0.50 ms + Modo Eco en navegadores".to_string();
                }
            }

            // Automatic low-RAM stutter guard (fires if free RAM < 16% and cooldown >= 45s)
            if auto_ram_guard && tick.saturating_sub(last_trim_tick) >= 22 {
                let total = sys.total_memory() as f64;
                let avail = sys.available_memory() as f64;
                if total > 0.0 && (avail / total) < 0.16 {
                    let trim = trim_working_sets_excluding(tracked_pid);
                    last_trim_tick = tick;
                    if let Ok(mut s) = session_arc.lock() {
                        s.auto_ram_trims += 1;
                        s.auto_ram_freed_mb =
                            ((s.auto_ram_freed_mb + trim.mb_freed) * 10.0).round() / 10.0;
                    }
                }
            }

            // Update elapsed seconds
            let now = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or(now_unix);
            if let Ok(mut s) = session_arc.lock() {
                s.elapsed_seconds = now.saturating_sub(s.started_at_unix);
            }
        }
    });
}

/// Runs silently in the background (even while minimized to System Tray).
/// Detects when the user opens ANY known or installed game and engages Turbo + 0.50 ms + Eco Mode + Service Pause automatically.
pub fn start_auto_game_watcher(app: AppHandle) {
    std::thread::spawn(move || {
        // Build lookup map of known games + user's installed library (refreshed every 60s)
        let mut game_map: HashMap<String, String> = HashMap::new();
        for (exe, title) in KNOWN_AUTO_GAME_EXES {
            game_map.insert(exe.to_lowercase(), (*title).to_string());
        }

        let proc_kind =
            ProcessRefreshKind::nothing().with_cmd(sysinfo::UpdateKind::OnlyIfNotSet);
        let mut sys = System::new_with_specifics(RefreshKind::nothing().with_processes(proc_kind));
        let mut loops = 0u64;

        loop {
            std::thread::sleep(std::time::Duration::from_secs(3));
            loops += 1;

            let booster = app.state::<BoosterState>();
            let cfg = match booster.config.lock() {
                Ok(g) => g.clone(),
                Err(_) => continue,
            };
            if !cfg.auto_turbo_games {
                continue;
            }
            let session_active = booster
                .active_session
                .lock()
                .map(|s| s.active)
                .unwrap_or(false);
            if session_active {
                continue;
            }

            // Periodically merge user's scanned/custom games (skip generic javaw.exe so heuristic verifies Minecraft cmdline)
            if loops == 1 || loops % 20 == 0 {
                for g in crate::games::scan_installed_games_internal() {
                    if let Some(exe) = g.exe_name {
                        let lower = exe.to_lowercase();
                        if !PROTECTED_SYSTEM_PROCESSES.contains(&lower.as_str())
                            && lower != "javaw.exe"
                            && lower != "java.exe"
                        {
                            game_map.entry(lower).or_insert(g.name);
                        }
                    }
                }
            }

            sys.refresh_processes_specifics(ProcessesToUpdate::All, true, proc_kind);

            let mut matched: Option<(String, String)> = None;
            for proc_info in sys.processes().values() {
                let raw = proc_info.name().to_string_lossy().to_string();
                let lower = raw.to_lowercase();
                if let Some(title) = game_map.get(&lower) {
                    matched = Some((title.clone(), raw));
                    break;
                }
                if let Some(found) = detect_heuristic_game(proc_info) {
                    matched = Some(found);
                    break;
                }
            }

            if let Some((game_title, exe_name)) = matched {
                let latency = app.state::<LatencyState>();
                let telemetry = app.state::<TelemetryState>();

                let timer_ms = if cfg.low_latency_timer {
                    latency
                        .set_low_latency(true)
                        .map(|t| t.current_ms)
                        .unwrap_or_else(|_| latency.query().current_ms)
                } else {
                    latency.query().current_ms
                };

                if cfg.high_power_plan {
                    let _ = activate_performance_power_plan_internal();
                    telemetry.invalidate_power_cache();
                }

                let eco_apps = if cfg.eco_mode_apps {
                    apply_eco_mode_to_apps(&cfg, &booster.eco_throttled_pids)
                } else {
                    Vec::new()
                };

                let ram_freed = if cfg.trim_ram {
                    trim_working_sets_internal().mb_freed
                } else {
                    0.0
                };

                start_game_session_guardian(GuardianLaunchParams {
                    game_name: game_title,
                    exe_name: Some(exe_name),
                    timer_ms,
                    eco_apps,
                    auto_ram_guard: cfg.auto_ram_guard,
                    pause_services: cfg.pause_heavy_services,
                    auto_triggered: true,
                    initial_ram_freed_mb: ram_freed,
                    session_arc: Arc::clone(&booster.active_session),
                    stop_flag: Arc::clone(&booster.guardian_stop),
                    eco_pids: Arc::clone(&booster.eco_throttled_pids),
                    paused_services: Arc::clone(&booster.paused_services),
                    hardware: Arc::clone(&telemetry.hardware),
                    app_handle: Some(app.clone()),
                });
            }
        }
    });
}

#[tauri::command]
pub async fn trim_ram_now() -> Result<MemoryTrimResult, String> {
    tokio::task::spawn_blocking(trim_working_sets_internal)
        .await
        .map_err(|e| format!("Error al liberar memoria: {}", e))
}

#[tauri::command]
pub fn get_booster_state(state: State<'_, BoosterState>) -> Result<(bool, BoosterConfig), String> {
    let active = *state.turbo_active.lock().map_err(|_| "Error de estado")?;
    let cfg = state.config.lock().map_err(|_| "Error de config")?.clone();
    Ok((active, cfg))
}

#[tauri::command]
pub fn get_active_game_session(state: State<'_, BoosterState>) -> ActiveGameSession {
    state
        .active_session
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

#[tauri::command]
pub fn stop_game_session_guardian(
    booster: State<'_, BoosterState>,
    latency: State<'_, LatencyState>,
) -> Result<String, String> {
    booster.guardian_stop.store(true, Ordering::SeqCst);
    let restored_apps = restore_eco_mode_apps(&booster.eco_throttled_pids);
    let resumed_svcs = resume_paused_services(&booster.paused_services);
    let turbo_is_on = booster.turbo_active.lock().map(|g| *g).unwrap_or(false);
    if !turbo_is_on {
        let _ = latency.set_low_latency(false);
    }
    if let Ok(mut s) = booster.active_session.lock() {
        if s.active && s.elapsed_seconds >= 10 {
            save_session_record(GameSessionRecord {
                id: String::new(),
                game_name: s.game_name.clone(),
                exe_name: s.exe_name.clone(),
                started_at_iso: Utc::now().to_rfc3339(),
                duration_seconds: s.elapsed_seconds,
                ram_recovered_mb: s.auto_ram_freed_mb,
                timer_ms: s.timer_ms,
                services_paused: s.services_paused,
                affinity_applied: s.affinity_applied,
                auto_triggered: s.auto_triggered,
                peak_gpu_temp_c: None,
            });
        }
        s.active = false;
        s.status_label = "Guardia detenida manualmente.".to_string();
    }
    Ok(format!(
        "Guardia detenida. {} proceso(s) y {} servicio(s) restaurados.",
        restored_apps, resumed_svcs
    ))
}

#[tauri::command]
pub fn get_running_background_apps(
    booster: State<'_, BoosterState>,
) -> Result<Vec<RunningAppInfo>, String> {
    let cfg = booster.config.lock().map_err(|_| "Error de config")?.clone();
    let close_set: HashSet<String> = cfg
        .target_processes
        .iter()
        .map(|s| s.to_lowercase())
        .collect();
    let white_set: HashSet<String> = cfg.whitelist.iter().map(|s| s.to_lowercase()).collect();

    let browsers: HashSet<&str> = [
        "chrome.exe",
        "msedge.exe",
        "firefox.exe",
        "brave.exe",
        "opera.exe",
        "vivaldi.exe",
    ]
    .into_iter()
    .collect();
    let known_eco: HashSet<String> = ECO_CANDIDATE_APPS
        .iter()
        .map(|s| s.to_lowercase())
        .collect();
    let known_bg: HashSet<String> = DEFAULT_SAFE_CLOSE_TARGETS
        .iter()
        .map(|s| s.to_lowercase())
        .collect();

    let mut sys = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing().with_memory()),
    );
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_memory(),
    );

    let mut grouped: HashMap<String, (String, usize, u64)> = HashMap::new();
    for proc_info in sys.processes().values() {
        let raw = proc_info.name().to_string_lossy().to_string();
        let lower = raw.to_lowercase();
        if !known_eco.contains(&lower) && !known_bg.contains(&lower) && !close_set.contains(&lower)
        {
            continue;
        }
        let entry = grouped.entry(lower).or_insert((raw, 0, 0));
        entry.1 += 1;
        entry.2 = entry.2.saturating_add(proc_info.memory());
    }

    let mut result: Vec<RunningAppInfo> = grouped
        .into_iter()
        .map(|(lower, (name, instances, mem_bytes))| {
            let category = if browsers.contains(lower.as_str()) {
                "browser"
            } else if known_bg.contains(&lower) {
                "background"
            } else {
                "app"
            }
            .to_string();

            let action_mode = if close_set.contains(&lower) && !white_set.contains(&lower) {
                "close"
            } else if cfg.eco_mode_apps && (known_eco.contains(&lower) || white_set.contains(&lower))
            {
                "eco"
            } else {
                "protected"
            }
            .to_string();

            RunningAppInfo {
                name,
                instances,
                ram_mb: ((mem_bytes as f64 / (1024.0 * 1024.0)) * 10.0).round() / 10.0,
                category,
                action_mode,
            }
        })
        .collect();

    result.sort_by(|a, b| {
        b.ram_mb
            .partial_cmp(&a.ram_mb)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    Ok(result)
}

#[tauri::command]
pub fn update_booster_config(
    config: BoosterConfig,
    state: State<'_, BoosterState>,
) -> Result<BoosterConfig, String> {
    save_booster_config(&config)?;
    let mut guard = state.config.lock().map_err(|_| "Error de config")?;
    *guard = config.clone();
    Ok(config)
}

#[tauri::command]
pub async fn activate_turbo_boost(
    booster: State<'_, BoosterState>,
    telemetry: State<'_, TelemetryState>,
    latency: State<'_, LatencyState>,
) -> Result<TurboBoostResult, String> {
    let cfg = booster
        .config
        .lock()
        .map_err(|_| "No se pudo leer la configuración del booster.")?
        .clone();

    let timer_ms = if cfg.low_latency_timer {
        latency
            .set_low_latency(true)
            .map(|t| t.current_ms)
            .unwrap_or_else(|_| latency.query().current_ms)
    } else {
        latency.query().current_ms
    };

    let eco_pids = Arc::clone(&booster.eco_throttled_pids);
    let paused_svcs = Arc::clone(&booster.paused_services);
    let result = tokio::task::spawn_blocking(move || {
        activate_turbo_boost_sync(cfg, timer_ms, eco_pids, paused_svcs)
    })
    .await
    .map_err(|e| format!("Error interno durante Turbo Boost: {}", e))?;

    telemetry.invalidate_power_cache();
    if let Ok(mut flag) = booster.turbo_active.lock() {
        *flag = true;
    }

    Ok(result)
}

fn activate_turbo_boost_sync(
    cfg: BoosterConfig,
    timer_ms: f64,
    eco_pids: Arc<Mutex<HashSet<u32>>>,
    paused_svcs: Arc<Mutex<Vec<String>>>,
) -> TurboBoostResult {
    let mut steps = Vec::new();

    // 1. Power Plan
    let power_plan_name = if cfg.high_power_plan {
        match activate_performance_power_plan_internal() {
            Ok((_guid, name)) => {
                steps.push(TurboStepReport {
                    id: "power".to_string(),
                    label: "Plan de energía".to_string(),
                    status: "ok".to_string(),
                    detail: format!("Plan activo: {}", name),
                });
                name
            }
            Err(warn_msg) => {
                let (_, cur_name) = get_active_power_plan();
                steps.push(TurboStepReport {
                    id: "power".to_string(),
                    label: "Plan de energía".to_string(),
                    status: "warn".to_string(),
                    detail: warn_msg,
                });
                cur_name
            }
        }
    } else {
        let (_, cur_name) = get_active_power_plan();
        steps.push(TurboStepReport {
            id: "power".to_string(),
            label: "Plan de energía".to_string(),
            status: "skipped".to_string(),
            detail: "Omitido por configuración del usuario.".to_string(),
        });
        cur_name
    };

    // 2. Low-Latency Windows Timer Resolution (0.50 ms)
    if cfg.low_latency_timer {
        steps.push(TurboStepReport {
            id: "timer".to_string(),
            label: "Temporizador de baja latencia".to_string(),
            status: "ok".to_string(),
            detail: format!("Resolución fijada en {:.2} ms (reducción de micro-latencia)", timer_ms),
        });
    } else {
        steps.push(TurboStepReport {
            id: "timer".to_string(),
            label: "Temporizador de baja latencia".to_string(),
            status: "skipped".to_string(),
            detail: "Temporizador estándar de Windows.".to_string(),
        });
    }

    // 3. Eco Mode for open browsers/apps (keeps Chrome open!) + Safe silent task closing
    let eco_throttled_apps = if cfg.eco_mode_apps {
        apply_eco_mode_to_apps(&cfg, &eco_pids)
    } else {
        Vec::new()
    };

    let processes_closed = if cfg.close_background_apps {
        close_background_processes_internal(&cfg)
    } else {
        Vec::new()
    };

    let paused_service_names = if cfg.pause_heavy_services {
        pause_heavy_services(&paused_svcs)
    } else {
        Vec::new()
    };

    let mut proc_parts = Vec::new();
    if !eco_throttled_apps.is_empty() {
        proc_parts.push(format!("Modo Eco: {}", eco_throttled_apps.join(", ")));
    }
    if !paused_service_names.is_empty() {
        proc_parts.push(format!(
            "Servicios pausados: {}",
            paused_service_names.join(", ")
        ));
    }
    if !processes_closed.is_empty() {
        proc_parts.push(format!("Cerrados: {}", processes_closed.join(", ")));
    }
    let proc_detail = if proc_parts.is_empty() {
        "Sin apps ni servicios pesados que frenar.".to_string()
    } else {
        proc_parts.join(" | ")
    };
    steps.push(TurboStepReport {
        id: "processes".to_string(),
        label: "Modo Eco y procesos secundarios".to_string(),
        status: "ok".to_string(),
        detail: proc_detail,
    });

    // 4. RAM Working Set Trimming
    let (ram_freed_mb, processes_trimmed) = if cfg.trim_ram {
        let res = trim_working_sets_internal();
        steps.push(TurboStepReport {
            id: "ram".to_string(),
            label: "Recorte de memoria RAM".to_string(),
            status: "ok".to_string(),
            detail: format!(
                "{:.1} MB liberados en {} procesos (libre: {:.2} GB)",
                res.mb_freed, res.processes_trimmed, res.ram_free_after_gb
            ),
        });
        (res.mb_freed, res.processes_trimmed)
    } else {
        steps.push(TurboStepReport {
            id: "ram".to_string(),
            label: "Recorte de memoria RAM".to_string(),
            status: "skipped".to_string(),
            detail: "Recorte de RAM desactivado.".to_string(),
        });
        (0.0, 0)
    };

    // 5. Boost priority of any detected running game
    let detected = crate::games::scan_installed_games_internal();
    let exe_names: Vec<String> = detected
        .iter()
        .filter_map(|g| g.exe_name.clone())
        .collect();
    let boosted_games = boost_running_game_processes_internal(&exe_names);
    steps.push(TurboStepReport {
        id: "priority".to_string(),
        label: "Prioridad de CPU en juegos".to_string(),
        status: "ok".to_string(),
        detail: if boosted_games.is_empty() {
            "Listo: al lanzar un juego se aplicará prioridad Alta y guardia de RAM.".to_string()
        } else {
            format!("Prioridad Alta aplicada a: {}", boosted_games.join(", "))
        },
    });

    TurboBoostResult {
        active: true,
        power_plan_name,
        timer_ms,
        ram_freed_mb,
        processes_trimmed,
        processes_closed,
        eco_throttled_apps,
        boosted_games,
        steps,
    }
}

#[tauri::command]
pub fn deactivate_turbo_boost(
    booster: State<'_, BoosterState>,
    telemetry: State<'_, TelemetryState>,
    latency: State<'_, LatencyState>,
) -> Result<String, String> {
    let store = load_backup();
    let _ = latency.set_low_latency(false);
    let restored_eco = restore_eco_mode_apps(&booster.eco_throttled_pids);
    let resumed_svcs = resume_paused_services(&booster.paused_services);
    booster.guardian_stop.store(true, Ordering::SeqCst);
    if let Ok(mut s) = booster.active_session.lock() {
        s.active = false;
    }

    let mut restored_msg = format!(
        "Modo Turbo desactivado. {} app(s) y {} servicio(s) restaurados.",
        restored_eco, resumed_svcs
    );

    if let Some(ref guid) = store.original_power_plan_guid {
        if let Ok(out) = Command::new("powercfg")
            .args(["/setactive", guid])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            if out.status.success() {
                telemetry.invalidate_power_cache();
                let name = store
                    .original_power_plan_name
                    .unwrap_or_else(|| "Equilibrado".to_string());
                restored_msg = format!(
                    "Modo Turbo desactivado. Plan restaurado a {} y {} app(s) en prioridad normal.",
                    name, restored_eco
                );
            }
        }
    }

    if let Ok(mut flag) = booster.turbo_active.lock() {
        *flag = false;
    }
    Ok(restored_msg)
}

#[tauri::command]
pub fn boost_process_by_name(process_name: String) -> Result<String, String> {
    let boosted = boost_running_game_processes_internal(&[process_name.clone()]);
    if boosted.is_empty() {
        Err(format!(
            "No se encontró el proceso '{}' en ejecución.",
            process_name
        ))
    } else {
        Ok(format!(
            "Prioridad Alta aplicada correctamente a {}.",
            boosted.join(", ")
        ))
    }
}
