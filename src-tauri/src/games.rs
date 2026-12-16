use crate::booster::{
    activate_performance_power_plan_internal, apply_eco_mode_to_apps,
    close_background_processes_internal, start_game_session_guardian, trim_working_sets_internal,
    BoosterState, GuardianLaunchParams,
};
use crate::latency::LatencyState;
use crate::safety::{app_data_dir, CREATE_NO_WINDOW};
use crate::telemetry::TelemetryState;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;
use tauri::State;
use winreg::enums::*;
use winreg::RegKey;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectedGame {
    pub id: String,
    pub name: String,
    pub platform: String, // "Steam" | "Epic Games" | "Riot Games" | "Personalizado"
    pub install_dir: String,
    pub launch_target: String,
    pub launch_kind: String, // "uri" | "exe" | "riot"
    pub exe_name: Option<String>,
    pub size_gb: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameLaunchResult {
    pub game_name: String,
    pub turbo_applied: bool,
    pub timer_ms: f64,
    pub ram_freed_mb: f64,
    pub processes_closed: usize,
    pub eco_throttled_apps: Vec<String>,
    pub priority_monitor_started: bool,
    pub message: String,
}

fn custom_games_path() -> PathBuf {
    app_data_dir().join("custom_games.json")
}

fn load_custom_games() -> Vec<DetectedGame> {
    if let Ok(raw) = fs::read_to_string(custom_games_path()) {
        if let Ok(list) = serde_json::from_str::<Vec<DetectedGame>>(&raw) {
            return list;
        }
    }
    Vec::new()
}

fn save_custom_games(list: &[DetectedGame]) -> Result<(), String> {
    let json = serde_json::to_string_pretty(list)
        .map_err(|e| format!("Error al serializar juegos personalizados: {}", e))?;
    fs::write(custom_games_path(), json)
        .map_err(|e| format!("No se pudo guardar custom_games.json: {}", e))
}

fn find_steam_root() -> Option<PathBuf> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok(key) = hkcu.open_subkey_with_flags("Software\\Valve\\Steam", KEY_READ) {
        if let Ok(p) = key.get_value::<String, _>("SteamPath") {
            let pb = PathBuf::from(p.replace('/', "\\"));
            if pb.exists() {
                return Some(pb);
            }
        }
    }
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    for sub in [
        "SOFTWARE\\WOW6432Node\\Valve\\Steam",
        "SOFTWARE\\Valve\\Steam",
    ] {
        if let Ok(key) = hklm.open_subkey_with_flags(sub, KEY_READ) {
            if let Ok(p) = key.get_value::<String, _>("InstallPath") {
                let pb = PathBuf::from(p);
                if pb.exists() {
                    return Some(pb);
                }
            }
        }
    }
    let fallback = PathBuf::from("C:\\Program Files (x86)\\Steam");
    if fallback.exists() {
        Some(fallback)
    } else {
        None
    }
}

fn parse_vdf_value(line: &str, key_name: &str) -> Option<String> {
    let mut parts = Vec::new();
    let mut in_quote = false;
    let mut current = String::new();
    let mut escaped = false;

    for ch in line.chars() {
        if escaped {
            current.push(ch);
            escaped = false;
            continue;
        }
        if ch == '\\' && in_quote {
            escaped = true;
            continue;
        }
        if ch == '"' {
            if in_quote {
                parts.push(std::mem::take(&mut current));
                in_quote = false;
            } else {
                in_quote = true;
            }
        } else if in_quote {
            current.push(ch);
        }
    }

    if parts.len() >= 2 && parts[0].eq_ignore_ascii_case(key_name) {
        Some(parts[1].clone())
    } else {
        None
    }
}

fn find_likely_game_exe(dir: &Path) -> Option<PathBuf> {
    let skip_words = [
        "unins",
        "crash",
        "redist",
        "vcredist",
        "dxsetup",
        "unitycrashhandler",
        "easyanticheat_setup",
        "battleye",
        "updater",
        "report",
        "launcherhelper",
        "dotnet",
        "ue4prereq",
        "ueprereq",
    ];

    let mut best: Option<(u64, PathBuf)> = None;
    let mut stack = vec![(dir.to_path_buf(), 0usize)];
    while let Some((cur, d)) = stack.pop() {
        let Ok(entries) = fs::read_dir(&cur) else {
            continue;
        };
        for entry in entries.flatten() {
            let p = entry.path();
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            if meta.is_file() {
                let is_exe = p
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|e| e.eq_ignore_ascii_case("exe"))
                    .unwrap_or(false);
                if !is_exe {
                    continue;
                }
                let fname = p
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("")
                    .to_lowercase();
                if skip_words.iter().any(|w| fname.contains(w)) {
                    continue;
                }
                let sz = meta.len();
                if best.as_ref().map(|(b, _)| sz > *b).unwrap_or(true) {
                    best = Some((sz, p));
                }
            } else if meta.is_dir() && d < 2 {
                stack.push((p, d + 1));
            }
        }
    }

    best.map(|(_, p)| p)
}

fn scan_steam_games() -> Vec<DetectedGame> {
    let mut games = Vec::new();
    let Some(steam_root) = find_steam_root() else {
        return games;
    };

    let mut library_paths = HashSet::new();
    library_paths.insert(steam_root.clone());

    let vdf_path = steam_root.join("steamapps").join("libraryfolders.vdf");
    if let Ok(content) = fs::read_to_string(&vdf_path) {
        for line in content.lines() {
            if let Some(raw_path) = parse_vdf_value(line, "path") {
                let pb = PathBuf::from(raw_path.replace("\\\\", "\\"));
                if pb.exists() {
                    library_paths.insert(pb);
                }
            }
        }
    }

    let ignored_appids: HashSet<&str> = [
        "228980", "1070560", "1391110", "1493710", "1628350",
    ]
    .into_iter()
    .collect();

    for lib in library_paths {
        let steamapps = lib.join("steamapps");
        let Ok(entries) = fs::read_dir(&steamapps) else {
            continue;
        };
        for entry in entries.flatten() {
            let p = entry.path();
            let fname = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if !fname.starts_with("appmanifest_") || !fname.ends_with(".acf") {
                continue;
            }
            let Ok(content) = fs::read_to_string(&p) else {
                continue;
            };
            let mut appid = None;
            let mut name = None;
            let mut installdir = None;
            let mut size_bytes: Option<u64> = None;

            for line in content.lines() {
                if appid.is_none() {
                    appid = parse_vdf_value(line, "appid");
                }
                if name.is_none() {
                    name = parse_vdf_value(line, "name");
                }
                if installdir.is_none() {
                    installdir = parse_vdf_value(line, "installdir");
                }
                if size_bytes.is_none() {
                    if let Some(sz) = parse_vdf_value(line, "SizeOnDisk") {
                        size_bytes = sz.parse::<u64>().ok();
                    }
                }
            }

            let (Some(appid), Some(name), Some(installdir)) = (appid, name, installdir) else {
                continue;
            };
            if ignored_appids.contains(appid.as_str())
                || name.to_lowercase().contains("proton")
                || name.to_lowercase().contains("redistributable")
            {
                continue;
            }

            let game_dir = steamapps.join("common").join(&installdir);
            if !game_dir.exists() {
                continue;
            }

            let exe_name = find_likely_game_exe(&game_dir)
                .and_then(|ep| ep.file_name().map(|n| n.to_string_lossy().to_string()));
            let size_gb = size_bytes
                .map(|b| ((b as f64 / (1024.0 * 1024.0 * 1024.0)) * 100.0).round() / 100.0);

            games.push(DetectedGame {
                id: format!("steam-{}", appid),
                name,
                platform: "Steam".to_string(),
                install_dir: game_dir.to_string_lossy().to_string(),
                launch_target: format!("steam://rungameid/{}", appid),
                launch_kind: "uri".to_string(),
                exe_name,
                size_gb,
            });
        }
    }

    games
}

fn scan_epic_games() -> Vec<DetectedGame> {
    let mut games = Vec::new();
    let manifests_dir = PathBuf::from("C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests");
    let Ok(entries) = fs::read_dir(&manifests_dir) else {
        return games;
    };

    for entry in entries.flatten() {
        let p = entry.path();
        if p.extension().and_then(|e| e.to_str()) != Some("item") {
            continue;
        }
        let Ok(raw) = fs::read_to_string(&p) else {
            continue;
        };
        let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) else {
            continue;
        };
        let name = val
            .get("DisplayName")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let install_loc = val
            .get("InstallLocation")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let launch_exe = val
            .get("LaunchExecutable")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let app_name = val
            .get("AppName")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let catalog_ns = val
            .get("CatalogNamespace")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let catalog_item = val
            .get("CatalogItemId")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let install_size = val.get("InstallSize").and_then(|v| v.as_u64());

        if name.is_empty() || install_loc.is_empty() {
            continue;
        }
        let dir = PathBuf::from(&install_loc);
        if !dir.exists() {
            continue;
        }

        let exe_path = if !launch_exe.is_empty() {
            dir.join(&launch_exe)
        } else {
            find_likely_game_exe(&dir).unwrap_or_default()
        };
        let exe_name = exe_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string());

        let (launch_target, launch_kind) =
            if !catalog_ns.is_empty() && !catalog_item.is_empty() && !app_name.is_empty() {
                (
                    format!(
                        "com.epicgames.launcher://apps/{}%3A{}%3A{}?action=launch&silent=true",
                        catalog_ns, catalog_item, app_name
                    ),
                    "uri".to_string(),
                )
            } else if exe_path.exists() {
                (exe_path.to_string_lossy().to_string(), "exe".to_string())
            } else {
                continue;
            };

        let size_gb = install_size
            .map(|b| ((b as f64 / (1024.0 * 1024.0 * 1024.0)) * 100.0).round() / 100.0);

        games.push(DetectedGame {
            id: format!(
                "epic-{}",
                if !app_name.is_empty() {
                    app_name
                } else {
                    name.clone()
                }
            ),
            name,
            platform: "Epic Games".to_string(),
            install_dir: install_loc,
            launch_target,
            launch_kind,
            exe_name,
            size_gb,
        });
    }

    games
}

fn scan_riot_games() -> Vec<DetectedGame> {
    let mut games = Vec::new();
    let riot_installs = PathBuf::from("C:\\ProgramData\\Riot Games\\RiotClientInstalls.json");
    let riot_client_exe = if let Ok(raw) = fs::read_to_string(&riot_installs) {
        serde_json::from_str::<serde_json::Value>(&raw)
            .ok()
            .and_then(|v| {
                v.get("rc_live")
                    .or_else(|| v.get("rc_default"))
                    .and_then(|x| x.as_str())
                    .map(PathBuf::from)
            })
            .filter(|p| p.exists())
    } else {
        None
    };

    let known_riot: &[(&str, &str, &str, &str)] = &[
        (
            "valorant",
            "VALORANT",
            "VALORANT\\live",
            "VALORANT-Win64-Shipping.exe",
        ),
        (
            "league_of_legends",
            "League of Legends",
            "League of Legends",
            "LeagueClient.exe",
        ),
        ("bacon", "Legends of Runeterra", "LoR\\live", "LoR.exe"),
    ];

    let base_dirs = [
        PathBuf::from("C:\\Riot Games"),
        PathBuf::from("D:\\Riot Games"),
        PathBuf::from("E:\\Riot Games"),
    ];

    let mut seen = HashSet::new();
    for base in &base_dirs {
        if !base.exists() {
            continue;
        }
        for (product_id, display_name, rel_folder, exe_name) in known_riot {
            if seen.contains(*product_id) {
                continue;
            }
            let game_dir = base.join(rel_folder);
            if !game_dir.exists() {
                continue;
            }
            seen.insert(*product_id);

            let (launch_target, launch_kind) = if let Some(ref client) = riot_client_exe {
                (
                    format!(
                        "{}|--launch-product={}|--launch-patchline=live",
                        client.to_string_lossy(),
                        product_id
                    ),
                    "riot".to_string(),
                )
            } else {
                let fallback_exe = find_likely_game_exe(&game_dir).unwrap_or(game_dir.clone());
                (fallback_exe.to_string_lossy().to_string(), "exe".to_string())
            };

            games.push(DetectedGame {
                id: format!("riot-{}", product_id),
                name: display_name.to_string(),
                platform: "Riot Games".to_string(),
                install_dir: game_dir.to_string_lossy().to_string(),
                launch_target,
                launch_kind,
                exe_name: Some(exe_name.to_string()),
                size_gb: None,
            });
        }
    }

    games
}

fn scan_roblox_games() -> Vec<DetectedGame> {
    let mut games = Vec::new();
    let mut bases = Vec::new();
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        bases.push(PathBuf::from(local).join("Roblox").join("Versions"));
    }
    bases.push(PathBuf::from("C:\\Program Files (x86)\\Roblox\\Versions"));
    bases.push(PathBuf::from("C:\\Program Files\\Roblox\\Versions"));

    for base in bases {
        let Ok(entries) = fs::read_dir(&base) else {
            continue;
        };
        for entry in entries.flatten() {
            let p = entry.path().join("RobloxPlayerBeta.exe");
            if p.exists() && p.is_file() {
                games.push(DetectedGame {
                    id: "roblox-player".to_string(),
                    name: "Roblox".to_string(),
                    platform: "Roblox".to_string(),
                    install_dir: entry.path().to_string_lossy().to_string(),
                    launch_target: p.to_string_lossy().to_string(),
                    launch_kind: "exe".to_string(),
                    exe_name: Some("RobloxPlayerBeta.exe".to_string()),
                    size_gb: None,
                });
                return games;
            }
        }
    }
    games
}

fn scan_minecraft_games() -> Vec<DetectedGame> {
    let mut games = Vec::new();
    let local = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let roaming = std::env::var("APPDATA").unwrap_or_default();

    let candidates: Vec<(&str, &str, PathBuf, &str)> = vec![
        (
            "minecraft-official",
            "Minecraft Launcher",
            PathBuf::from("C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe"),
            "javaw.exe",
        ),
        (
            "minecraft-official-pf",
            "Minecraft Launcher",
            PathBuf::from("C:\\Program Files (x86)\\Minecraft Launcher\\MinecraftLauncher.exe"),
            "javaw.exe",
        ),
        (
            "minecraft-lunar",
            "Minecraft (Lunar Client)",
            PathBuf::from(&local).join("Programs\\launcher\\Lunar Client.exe"),
            "javaw.exe",
        ),
        (
            "minecraft-badlion",
            "Minecraft (Badlion Client)",
            PathBuf::from(&local).join("Programs\\Badlion Client\\Badlion Client.exe"),
            "javaw.exe",
        ),
        (
            "minecraft-prism",
            "Minecraft (Prism Launcher)",
            PathBuf::from(&local).join("Programs\\PrismLauncher\\prismlauncher.exe"),
            "javaw.exe",
        ),
        (
            "minecraft-modrinth",
            "Minecraft (Modrinth App)",
            PathBuf::from(&local).join("Programs\\Modrinth App\\Modrinth App.exe"),
            "javaw.exe",
        ),
        (
            "minecraft-tlauncher",
            "Minecraft (TLauncher)",
            PathBuf::from(&roaming).join(".minecraft\\TLauncher.exe"),
            "javaw.exe",
        ),
    ];

    let mut seen_official = false;
    for (id, name, path, target_exe) in candidates {
        if id.starts_with("minecraft-official") && seen_official {
            continue;
        }
        if path.exists() && path.is_file() {
            if id.starts_with("minecraft-official") {
                seen_official = true;
            }
            games.push(DetectedGame {
                id: id.to_string(),
                name: name.to_string(),
                platform: "Minecraft".to_string(),
                install_dir: path
                    .parent()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default(),
                launch_target: path.to_string_lossy().to_string(),
                launch_kind: "exe".to_string(),
                exe_name: Some(target_exe.to_string()),
                size_gb: None,
            });
        }
    }

    // Minecraft Bedrock UWP check
    if !local.is_empty() {
        let uwp_pkg = PathBuf::from(&local).join("Packages\\Microsoft.MinecraftUWP_8wekyb3d8bbwe");
        if uwp_pkg.exists() {
            games.push(DetectedGame {
                id: "minecraft-bedrock".to_string(),
                name: "Minecraft Bedrock".to_string(),
                platform: "Minecraft".to_string(),
                install_dir: uwp_pkg.to_string_lossy().to_string(),
                launch_target: "minecraft://".to_string(),
                launch_kind: "uri".to_string(),
                exe_name: Some("Minecraft.Windows.exe".to_string()),
                size_gb: None,
            });
        }
    }

    games
}

fn scan_xbox_gamepass_games() -> Vec<DetectedGame> {
    let mut games = Vec::new();
    for drive in 'C'..='Z' {
        let root = PathBuf::from(format!("{}:\\XboxGames", drive));
        let Ok(entries) = fs::read_dir(&root) else {
            continue;
        };
        for entry in entries.flatten() {
            let game_root = entry.path();
            if !game_root.is_dir() {
                continue;
            }
            let content_dir = game_root.join("Content");
            let scan_dir = if content_dir.exists() {
                content_dir
            } else {
                game_root.clone()
            };
            let folder_name = game_root
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            if folder_name.is_empty()
                || folder_name.eq_ignore_ascii_case("GameSave")
                || folder_name.eq_ignore_ascii_case("Minecraft Launcher")
            {
                continue;
            }
            let Some(exe_path) = find_likely_game_exe(&scan_dir) else {
                continue;
            };
            let exe_name = exe_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string());
            games.push(DetectedGame {
                id: format!("xbox-{}", folder_name.to_lowercase().replace(' ', "-")),
                name: folder_name,
                platform: "Xbox / Game Pass".to_string(),
                install_dir: scan_dir.to_string_lossy().to_string(),
                launch_target: exe_path.to_string_lossy().to_string(),
                launch_kind: "exe".to_string(),
                exe_name,
                size_gb: None,
            });
        }
    }
    games
}

fn scan_gog_games() -> Vec<DetectedGame> {
    let mut games = Vec::new();
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let Ok(gog_root) =
        hklm.open_subkey_with_flags("SOFTWARE\\WOW6432Node\\GOG.com\\Games", KEY_READ)
    else {
        return games;
    };

    for sub in gog_root.enum_keys().flatten() {
        let Ok(key) = gog_root.open_subkey_with_flags(&sub, KEY_READ) else {
            continue;
        };
        let name = key.get_value::<String, _>("gameName").unwrap_or_default();
        let path_str = key.get_value::<String, _>("path").unwrap_or_default();
        let exe_str = key.get_value::<String, _>("exe").unwrap_or_default();
        if name.is_empty() || path_str.is_empty() {
            continue;
        }
        let dir = PathBuf::from(&path_str);
        if !dir.exists() {
            continue;
        }
        let exe_path = if !exe_str.is_empty() && Path::new(&exe_str).exists() {
            PathBuf::from(&exe_str)
        } else if let Some(found) = find_likely_game_exe(&dir) {
            found
        } else {
            continue;
        };
        let exe_name = exe_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string());
        games.push(DetectedGame {
            id: format!("gog-{}", sub),
            name,
            platform: "GOG".to_string(),
            install_dir: path_str,
            launch_target: exe_path.to_string_lossy().to_string(),
            launch_kind: "exe".to_string(),
            exe_name,
            size_gb: None,
        });
    }
    games
}

fn scan_ubisoft_games() -> Vec<DetectedGame> {
    let mut games = Vec::new();
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let Ok(ubi_root) = hklm.open_subkey_with_flags(
        "SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs",
        KEY_READ,
    ) else {
        return games;
    };

    for sub in ubi_root.enum_keys().flatten() {
        let Ok(key) = ubi_root.open_subkey_with_flags(&sub, KEY_READ) else {
            continue;
        };
        let install_dir = key.get_value::<String, _>("InstallDir").unwrap_or_default();
        let dir = PathBuf::from(install_dir.trim_end_matches(['\\', '/']));
        if !dir.exists() {
            continue;
        }
        let name = dir
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| format!("Ubisoft Game {}", sub));
        let Some(exe_path) = find_likely_game_exe(&dir) else {
            continue;
        };
        let exe_name = exe_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string());
        games.push(DetectedGame {
            id: format!("ubisoft-{}", sub),
            name,
            platform: "Ubisoft".to_string(),
            install_dir: dir.to_string_lossy().to_string(),
            launch_target: format!("uplay://launch/{}/0", sub),
            launch_kind: "uri".to_string(),
            exe_name,
            size_gb: None,
        });
    }
    games
}

/// Scans Battle.net (Blizzard) & EA App games from Windows Uninstall registry keys.
fn scan_battlenet_and_ea_games() -> Vec<DetectedGame> {
    let mut games = Vec::new();
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let roots = [
        "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
        "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    ];

    for root_path in roots {
        let Ok(uninstall) = hklm.open_subkey_with_flags(root_path, KEY_READ) else {
            continue;
        };
        for sub in uninstall.enum_keys().flatten() {
            let Ok(entry) = uninstall.open_subkey_with_flags(&sub, KEY_READ) else {
                continue;
            };
            let publisher = entry.get_value::<String, _>("Publisher").unwrap_or_default();
            let pub_lower = publisher.to_lowercase();
            let platform = if pub_lower.contains("blizzard") {
                "Battle.net"
            } else if pub_lower.contains("electronic arts") || pub_lower == "ea" {
                "EA App"
            } else {
                continue;
            };

            let display_name = entry
                .get_value::<String, _>("DisplayName")
                .unwrap_or_default();
            let name_lower = display_name.to_lowercase();
            if display_name.is_empty()
                || name_lower.contains("battle.net")
                || name_lower.contains("ea app")
                || name_lower.contains("origin")
                || name_lower.contains("anticheat")
                || name_lower.contains("redistributable")
            {
                continue;
            }

            let install_loc = entry
                .get_value::<String, _>("InstallLocation")
                .unwrap_or_default();
            let dir = PathBuf::from(install_loc.trim().trim_matches('"'));
            if !dir.exists() || !dir.is_dir() {
                continue;
            }

            let Some(exe_path) = find_likely_game_exe(&dir) else {
                continue;
            };
            let exe_name = exe_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string());

            games.push(DetectedGame {
                id: format!(
                    "{}-{}",
                    platform.to_lowercase().replace([' ', '.'], ""),
                    sub.to_lowercase()
                ),
                name: display_name,
                platform: platform.to_string(),
                install_dir: dir.to_string_lossy().to_string(),
                launch_target: exe_path.to_string_lossy().to_string(),
                launch_kind: "exe".to_string(),
                exe_name,
                size_gb: None,
            });
        }
    }

    games
}

pub fn scan_installed_games_internal() -> Vec<DetectedGame> {
    let mut raw = Vec::new();
    raw.extend(scan_steam_games());
    raw.extend(scan_epic_games());
    raw.extend(scan_riot_games());
    raw.extend(scan_minecraft_games());
    raw.extend(scan_roblox_games());
    raw.extend(scan_xbox_gamepass_games());
    raw.extend(scan_battlenet_and_ea_games());
    raw.extend(scan_ubisoft_games());
    raw.extend(scan_gog_games());
    raw.extend(load_custom_games());

    // Deduplicate across stores by lowercased display name while preserving first-priority store entry
    let mut seen_names = HashSet::new();
    let mut all = Vec::new();
    for g in raw {
        let key = g.name.trim().to_lowercase();
        if seen_names.insert(key) {
            all.push(g);
        }
    }

    all.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    all
}

#[tauri::command]
pub async fn scan_games() -> Result<Vec<DetectedGame>, String> {
    tokio::task::spawn_blocking(scan_installed_games_internal)
        .await
        .map_err(|e| format!("Error al escanear biblioteca de juegos: {}", e))
}

#[tauri::command]
pub async fn pick_game_executable() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(|| {
        let ps = "Add-Type -AssemblyName System.Windows.Forms; \
                  $dlg = New-Object System.Windows.Forms.OpenFileDialog; \
                  $dlg.Title = 'Seleccionar ejecutable del juego (.exe)'; \
                  $dlg.Filter = 'Ejecutables (*.exe)|*.exe'; \
                  if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.FileName }";
        let out = Command::new("powershell.exe")
            .args(["-NoProfile", "-STA", "-Command", ps])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("No se pudo abrir el selector de archivos: {}", e))?;
        let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if path.is_empty() {
            Ok(None)
        } else {
            Ok(Some(path))
        }
    })
    .await
    .map_err(|e| format!("Error en selector de archivos: {}", e))?
}

#[tauri::command]
pub fn add_custom_game(name: String, exe_path: String) -> Result<DetectedGame, String> {
    let path = PathBuf::from(exe_path.trim());
    if !path.exists() || !path.is_file() {
        return Err("La ruta del ejecutable no existe en disco.".to_string());
    }
    let exe_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .ok_or_else(|| "Nombre de ejecutable inválido.".to_string())?;
    let clean_name = if name.trim().is_empty() {
        path.file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| exe_name.clone())
    } else {
        name.trim().to_string()
    };
    let install_dir = path
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    let game = DetectedGame {
        id: format!(
            "custom-{}",
            chrono::Utc::now().timestamp_millis()
        ),
        name: clean_name,
        platform: "Personalizado".to_string(),
        install_dir,
        launch_target: path.to_string_lossy().to_string(),
        launch_kind: "exe".to_string(),
        exe_name: Some(exe_name),
        size_gb: None,
    };

    let mut list = load_custom_games();
    list.push(game.clone());
    save_custom_games(&list)?;
    Ok(game)
}

#[tauri::command]
pub fn remove_custom_game(id: String) -> Result<(), String> {
    let mut list = load_custom_games();
    list.retain(|g| g.id != id);
    save_custom_games(&list)
}

#[tauri::command]
pub async fn launch_game_with_turbo(
    game: DetectedGame,
    booster: State<'_, BoosterState>,
    telemetry: State<'_, TelemetryState>,
    latency: State<'_, LatencyState>,
) -> Result<GameLaunchResult, String> {
    let cfg = booster
        .config
        .lock()
        .map_err(|_| "Error al leer configuración de Turbo.")?
        .clone();

    // 1. Engage Low-Latency 0.50ms Windows Timer Resolution right away
    let timer_ms = if cfg.low_latency_timer {
        latency
            .set_low_latency(true)
            .map(|t| t.current_ms)
            .unwrap_or_else(|_| latency.query().current_ms)
    } else {
        latency.query().current_ms
    };

    let eco_pids = Arc::clone(&booster.eco_throttled_pids);
    let paused_services = Arc::clone(&booster.paused_services);
    let hardware = Arc::clone(&telemetry.hardware);
    let session_arc = Arc::clone(&booster.active_session);
    let stop_flag = Arc::clone(&booster.guardian_stop);
    let game_clone = game.clone();
    let cfg_clone = cfg.clone();

    let result = tokio::task::spawn_blocking(move || -> Result<GameLaunchResult, String> {
        if cfg_clone.high_power_plan {
            let _ = activate_performance_power_plan_internal();
        }

        // Eco Mode for open browsers (keeps Chrome open, lowers CPU priority)
        let eco_apps = if cfg_clone.eco_mode_apps {
            apply_eco_mode_to_apps(&cfg_clone, &eco_pids)
        } else {
            Vec::new()
        };

        // Only close silent background junk (never Chrome unless user explicitly opted in)
        let closed = if cfg_clone.close_background_apps {
            close_background_processes_internal(&cfg_clone)
        } else {
            Vec::new()
        };

        let trim_res = if cfg_clone.trim_ram {
            trim_working_sets_internal()
        } else {
            crate::booster::MemoryTrimResult {
                processes_trimmed: 0,
                mb_freed: 0.0,
                ram_free_before_gb: 0.0,
                ram_free_after_gb: 0.0,
            }
        };

        // Launch the game silently without visible CMD window
        let launch_res = match game_clone.launch_kind.as_str() {
            "uri" => Command::new("cmd")
                .args(["/C", "start", "", &game_clone.launch_target])
                .creation_flags(CREATE_NO_WINDOW)
                .spawn(),
            "riot" => {
                let parts: Vec<&str> = game_clone.launch_target.split('|').collect();
                if parts.is_empty() {
                    return Err("Ruta de lanzamiento de Riot inválida.".to_string());
                }
                let mut cmd = Command::new(parts[0]);
                for arg in &parts[1..] {
                    cmd.arg(arg);
                }
                cmd.creation_flags(CREATE_NO_WINDOW).spawn()
            }
            _ => {
                let exe_path = PathBuf::from(&game_clone.launch_target);
                let mut cmd = Command::new(&exe_path);
                if let Some(parent) = exe_path.parent() {
                    cmd.current_dir(parent);
                }
                cmd.spawn()
            }
        };

        launch_res.map_err(|e| format!("No se pudo lanzar {}: {}", game_clone.name, e))?;

        // Start Active Game Session Guardian (Priority High + CPU Affinity + Heavy Service Pause + Auto Low-RAM Guard + Restore on Exit)
        start_game_session_guardian(GuardianLaunchParams {
            game_name: game_clone.name.clone(),
            exe_name: game_clone.exe_name.clone(),
            timer_ms,
            eco_apps: eco_apps.clone(),
            auto_ram_guard: cfg_clone.auto_ram_guard,
            pause_services: cfg_clone.pause_heavy_services,
            auto_triggered: false,
            initial_ram_freed_mb: trim_res.mb_freed,
            session_arc,
            stop_flag,
            eco_pids,
            paused_services,
            hardware,
            app_handle: None,
        });

        let eco_note = if eco_apps.is_empty() {
            String::new()
        } else {
            format!(", {} en Modo Eco sin cerrarse", eco_apps.len())
        };

        Ok(GameLaunchResult {
            game_name: game_clone.name.clone(),
            turbo_applied: true,
            timer_ms,
            ram_freed_mb: trim_res.mb_freed,
            processes_closed: closed.len(),
            eco_throttled_apps: eco_apps,
            priority_monitor_started: true,
            message: format!(
                "{} iniciado con Timer {:.2} ms, {:.1} MB liberados{}.",
                game_clone.name, timer_ms, trim_res.mb_freed, eco_note
            ),
        })
    })
    .await
    .map_err(|e| format!("Error interno al lanzar juego: {}", e))??;

    telemetry.invalidate_power_cache();
    if let Ok(mut flag) = booster.turbo_active.lock() {
        *flag = true;
    }

    Ok(result)
}
