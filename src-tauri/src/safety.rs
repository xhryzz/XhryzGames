use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;
use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
use winreg::enums::*;
use winreg::{RegKey, RegValue};

pub const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegistryBackupEntry {
    pub hive: String,
    pub subkey: String,
    pub value_name: String,
    pub existed: bool,
    pub value_type: Option<String>,
    pub dword_value: Option<u32>,
    pub string_value: Option<String>,
    pub binary_value: Option<Vec<u8>>,
    pub tweak_id: String,
    pub captured_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestorePointRecord {
    pub description: String,
    pub created_at: String,
    pub success: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BackupStore {
    pub created_at: String,
    pub updated_at: String,
    pub original_power_plan_guid: Option<String>,
    pub original_power_plan_name: Option<String>,
    pub restore_points: Vec<RestorePointRecord>,
    pub registry_entries: BTreeMap<String, RegistryBackupEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafetyStatus {
    pub is_admin: bool,
    pub backup_path: String,
    pub backup_exists: bool,
    pub backed_up_keys_count: usize,
    pub original_power_plan_guid: Option<String>,
    pub original_power_plan_name: Option<String>,
    pub restore_points: Vec<RestorePointRecord>,
    pub registry_entries: Vec<RegistryBackupEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreResult {
    pub restored_keys: usize,
    pub power_plan_restored: bool,
    pub errors: Vec<String>,
    pub message: String,
}

pub fn app_data_dir() -> PathBuf {
    let base = std::env::var("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::temp_dir());
    let dir = base.join("XhryzGames");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn backup_file_path() -> PathBuf {
    app_data_dir().join("backup.json")
}

pub fn is_elevated() -> bool {
    unsafe {
        let mut token = HANDLE::default();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_err() {
            return false;
        }
        let mut elevation = TOKEN_ELEVATION::default();
        let mut ret_len = 0u32;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            Some(&mut elevation as *mut _ as *mut std::ffi::c_void),
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut ret_len,
        )
        .is_ok();
        let _ = CloseHandle(token);
        ok && elevation.TokenIsElevated != 0
    }
}

pub fn load_backup() -> BackupStore {
    let path = backup_file_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(store) = serde_json::from_str::<BackupStore>(&raw) {
            return store;
        }
    }
    let now = Utc::now().to_rfc3339();
    BackupStore {
        created_at: now.clone(),
        updated_at: now,
        original_power_plan_guid: None,
        original_power_plan_name: None,
        restore_points: Vec::new(),
        registry_entries: BTreeMap::new(),
    }
}

pub fn save_backup(store: &mut BackupStore) -> Result<(), String> {
    let now = Utc::now().to_rfc3339();
    if store.created_at.is_empty() {
        store.created_at = now.clone();
    }
    store.updated_at = now;
    let path = backup_file_path();
    let json = serde_json::to_string_pretty(store)
        .map_err(|e| format!("Error al serializar el respaldo JSON: {}", e))?;
    fs::write(&path, json)
        .map_err(|e| format!("No se pudo escribir el respaldo en {}: {}", path.display(), e))
}

pub fn open_hive(hive: &str) -> Result<RegKey, String> {
    match hive {
        "HKCU" => Ok(RegKey::predef(HKEY_CURRENT_USER)),
        "HKLM" => Ok(RegKey::predef(HKEY_LOCAL_MACHINE)),
        other => Err(format!("Colmena del Registro no soportada: {}", other)),
    }
}

/// Captures the original state of a registry value BEFORE first modification.
/// Never overwrites an already captured factory value.
pub fn backup_registry_value_once(
    hive: &str,
    subkey: &str,
    value_name: &str,
    tweak_id: &str,
) -> Result<(), String> {
    let map_key = format!("{}\\{}::{}", hive, subkey, value_name);
    let mut store = load_backup();
    if store.registry_entries.contains_key(&map_key) {
        return Ok(());
    }

    let root = open_hive(hive)?;
    let entry = match root.open_subkey_with_flags(subkey, KEY_READ) {
        Ok(key) => match key.get_raw_value(value_name) {
            Ok(raw) => {
                let (vtype, dword_v, str_v, bin_v) = match raw.vtype {
                    REG_DWORD => {
                        let v = if raw.bytes.len() >= 4 {
                            Some(u32::from_le_bytes([
                                raw.bytes[0],
                                raw.bytes[1],
                                raw.bytes[2],
                                raw.bytes[3],
                            ]))
                        } else {
                            None
                        };
                        (Some("DWORD".to_string()), v, None, None)
                    }
                    REG_SZ | REG_EXPAND_SZ => {
                        let s: String = key.get_value(value_name).unwrap_or_default();
                        (Some("SZ".to_string()), None, Some(s), None)
                    }
                    _ => (Some("BINARY".to_string()), None, None, Some(raw.bytes)),
                };
                RegistryBackupEntry {
                    hive: hive.to_string(),
                    subkey: subkey.to_string(),
                    value_name: value_name.to_string(),
                    existed: true,
                    value_type: vtype,
                    dword_value: dword_v,
                    string_value: str_v,
                    binary_value: bin_v,
                    tweak_id: tweak_id.to_string(),
                    captured_at: Utc::now().to_rfc3339(),
                }
            }
            Err(_) => RegistryBackupEntry {
                hive: hive.to_string(),
                subkey: subkey.to_string(),
                value_name: value_name.to_string(),
                existed: false,
                value_type: None,
                dword_value: None,
                string_value: None,
                binary_value: None,
                tweak_id: tweak_id.to_string(),
                captured_at: Utc::now().to_rfc3339(),
            },
        },
        Err(_) => RegistryBackupEntry {
            hive: hive.to_string(),
            subkey: subkey.to_string(),
            value_name: value_name.to_string(),
            existed: false,
            value_type: None,
            dword_value: None,
            string_value: None,
            binary_value: None,
            tweak_id: tweak_id.to_string(),
            captured_at: Utc::now().to_rfc3339(),
        },
    };

    store.registry_entries.insert(map_key, entry);
    save_backup(&mut store)
}

pub fn backup_power_plan_once(guid: &str, name: &str) -> Result<(), String> {
    let mut store = load_backup();
    if store.original_power_plan_guid.is_none() && !guid.is_empty() {
        store.original_power_plan_guid = Some(guid.to_string());
        store.original_power_plan_name = Some(name.to_string());
        save_backup(&mut store)?;
    }
    Ok(())
}

pub fn decode_windows_oem(bytes: &[u8]) -> String {
    if let Ok(s) = std::str::from_utf8(bytes) {
        return s.to_string();
    }
    // Decode common CP850 / OEM Latin-1 accented bytes returned by Windows console tools (powercfg, ipconfig)
    bytes
        .iter()
        .map(|&b| match b {
            0x00..=0x7F => b as char,
            0x82 => 'é',
            0x85 => 'à',
            0x87 => 'ç',
            0x8A => 'è',
            0x90 => 'É',
            0xA0 => 'á',
            0xA1 => 'í',
            0xA2 => 'ó',
            0xA3 => 'ú',
            0xA4 => 'ñ',
            0xA5 => 'Ñ',
            0xB5 => 'Á',
            0xD6 => 'Í',
            0xE0 => 'Ó',
            0xE9 => 'Ú',
            0x81 => 'ü',
            0x9A => 'Ü',
            _ => ' ',
        })
        .collect()
}

pub fn get_active_power_plan() -> (String, String) {
    let output = Command::new("powercfg")
        .args(["/getactivescheme"])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    if let Ok(out) = output {
        let text = decode_windows_oem(&out.stdout);
        // Format: "Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Balanced)"
        let mut guid = String::new();
        for token in text.split_whitespace() {
            if token.len() == 36 && token.chars().filter(|&c| c == '-').count() == 4 {
                guid = token.to_string();
                break;
            }
        }
        let name = if let (Some(start), Some(end)) = (text.find('('), text.rfind(')')) {
            if end > start + 1 {
                text[start + 1..end].trim().to_string()
            } else {
                "Plan activo".to_string()
            }
        } else {
            "Plan activo".to_string()
        };
        if !guid.is_empty() {
            return (guid, name);
        }
    }
    (String::new(), "No detectado".to_string())
}

#[tauri::command]
pub fn get_safety_status() -> SafetyStatus {
    let path = backup_file_path();
    let exists = path.exists();
    let store = load_backup();
    let entries: Vec<RegistryBackupEntry> = store.registry_entries.values().cloned().collect();
    SafetyStatus {
        is_admin: is_elevated(),
        backup_path: path.to_string_lossy().to_string(),
        backup_exists: exists,
        backed_up_keys_count: entries.len(),
        original_power_plan_guid: store.original_power_plan_guid,
        original_power_plan_name: store.original_power_plan_name,
        restore_points: store.restore_points,
        registry_entries: entries,
    }
}

#[tauri::command]
pub async fn create_restore_point(description: Option<String>) -> Result<RestorePointRecord, String> {
    tokio::task::spawn_blocking(move || create_restore_point_sync(description))
        .await
        .map_err(|e| format!("Error interno al crear punto de restauración: {}", e))?
}

fn create_restore_point_sync(description: Option<String>) -> Result<RestorePointRecord, String> {
    if !is_elevated() {
        return Err(
            "Se requieren privilegios de Administrador para crear un Punto de Restauración de Windows. Reinicia XhryzGames como Administrador."
                .to_string(),
        );
    }

    let desc = description
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "XhryzGames - Respaldo previo a optimización".to_string());
    let safe_desc = desc.replace('\'', "");

    // Allow creating a restore point even if one was created recently, then call Checkpoint-Computer
    let ps_script = format!(
        "$ErrorActionPreference = 'Stop'; \
         try {{ Enable-ComputerRestore -Drive 'C:\\' -ErrorAction SilentlyContinue }} catch {{}}; \
         Checkpoint-Computer -Description '{}' -RestorePointType 'MODIFY_SETTINGS'",
        safe_desc
    );

    let output = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            &ps_script,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("No se pudo invocar PowerShell: {}", e))?;

    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();

    if output.status.success() {
        let record = RestorePointRecord {
            description: desc,
            created_at: Utc::now().to_rfc3339(),
            success: true,
            detail: "Punto de restauración registrado correctamente en Windows.".to_string(),
        };
        let mut store = load_backup();
        store.restore_points.insert(0, record.clone());
        if store.restore_points.len() > 15 {
            store.restore_points.truncate(15);
        }
        let _ = save_backup(&mut store);
        Ok(record)
    } else {
        let lower = stderr.to_lowercase();
        if lower.contains("1440") || lower.contains("frequency") || lower.contains("frecuencia") {
            let record = RestorePointRecord {
                description: desc,
                created_at: Utc::now().to_rfc3339(),
                success: true,
                detail: "Windows ya creó un punto de restauración en las últimas 24 horas (límite del sistema). Tu equipo ya cuenta con un punto reciente.".to_string(),
            };
            let mut store = load_backup();
            store.restore_points.insert(0, record.clone());
            let _ = save_backup(&mut store);
            Ok(record)
        } else {
            let reason = if !stderr.is_empty() {
                stderr
            } else if !stdout.is_empty() {
                stdout
            } else {
                "Protección del sistema desactivada o servicio VSS no disponible.".to_string()
            };
            Err(format!(
                "No se pudo crear el punto de restauración: {}",
                reason
            ))
        }
    }
}

#[tauri::command]
pub fn restart_windows_now() -> Result<String, String> {
    let out = Command::new("shutdown")
        .args([
            "/r",
            "/t",
            "5",
            "/c",
            "XhryzGames: reiniciando Windows para aplicar los ajustes de rendimiento.",
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("No se pudo solicitar el reinicio de Windows: {}", e))?;

    if out.status.success() {
        Ok("Windows se reiniciará en 5 segundos.".to_string())
    } else {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(format!(
            "No se pudo iniciar el reinicio automático: {}",
            if err.is_empty() {
                "reinicia manualmente desde el menú Inicio."
            } else {
                &err
            }
        ))
    }
}

#[tauri::command]
pub fn cancel_windows_restart() -> Result<String, String> {
    let out = Command::new("shutdown")
        .args(["/a"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("No se pudo cancelar el reinicio: {}", e))?;

    if out.status.success() {
        Ok("Reinicio cancelado correctamente.".to_string())
    } else {
        Err("No había ningún reinicio programado para cancelar.".to_string())
    }
}

#[tauri::command]
pub async fn restore_factory_defaults() -> Result<RestoreResult, String> {
    tokio::task::spawn_blocking(restore_factory_defaults_sync)
        .await
        .map_err(|e| format!("Error interno al restaurar valores: {}", e))?
}

fn restore_factory_defaults_sync() -> Result<RestoreResult, String> {
    let store = load_backup();
    let mut restored_keys = 0usize;
    let mut errors = Vec::new();

    for entry in store.registry_entries.values() {
        let root = match open_hive(&entry.hive) {
            Ok(r) => r,
            Err(e) => {
                errors.push(e);
                continue;
            }
        };

        if entry.existed {
            match root.create_subkey(&entry.subkey) {
                Ok((key, _)) => {
                    let write_res = match entry.value_type.as_deref() {
                        Some("DWORD") => {
                            if let Some(val) = entry.dword_value {
                                key.set_value(&entry.value_name, &val)
                            } else {
                                Ok(())
                            }
                        }
                        Some("SZ") => {
                            if let Some(ref val) = entry.string_value {
                                key.set_value(&entry.value_name, val)
                            } else {
                                Ok(())
                            }
                        }
                        Some("BINARY") => {
                            if let Some(ref bytes) = entry.binary_value {
                                key.set_raw_value(
                                    &entry.value_name,
                                    &RegValue {
                                        bytes: bytes.clone(),
                                        vtype: REG_BINARY,
                                    },
                                )
                            } else {
                                Ok(())
                            }
                        }
                        _ => Ok(()),
                    };
                    match write_res {
                        Ok(_) => restored_keys += 1,
                        Err(e) => errors.push(format!(
                            "{}\\{}::{}: {}",
                            entry.hive, entry.subkey, entry.value_name, e
                        )),
                    }
                }
                Err(e) => errors.push(format!("{}\\{}: {}", entry.hive, entry.subkey, e)),
            }
        } else {
            // Did not exist before XhryzGames touched it -> delete it cleanly
            if let Ok(key) = root.open_subkey_with_flags(&entry.subkey, KEY_SET_VALUE) {
                match key.delete_value(&entry.value_name) {
                    Ok(_) => restored_keys += 1,
                    Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                        restored_keys += 1;
                    }
                    Err(e) => errors.push(format!(
                        "No se pudo eliminar {}\\{}::{}: {}",
                        entry.hive, entry.subkey, entry.value_name, e
                    )),
                }
            } else {
                restored_keys += 1;
            }
        }
    }

    let mut power_plan_restored = false;
    if let Some(ref guid) = store.original_power_plan_guid {
        if let Ok(out) = Command::new("powercfg")
            .args(["/setactive", guid])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            power_plan_restored = out.status.success();
        }
    }

    let message = if restored_keys == 0 && !power_plan_restored && errors.is_empty() {
        "No había cambios registrados en el respaldo local para revertir.".to_string()
    } else if errors.is_empty() {
        format!(
            "Restauración completada: {} valores del Registro revertidos{}.",
            restored_keys,
            if power_plan_restored {
                " y plan de energía original restablecido"
            } else {
                ""
            }
        )
    } else {
        format!(
            "Se revirtieron {} valores con {} avisos de permisos.",
            restored_keys,
            errors.len()
        )
    };

    Ok(RestoreResult {
        restored_keys,
        power_plan_restored,
        errors,
        message,
    })
}
