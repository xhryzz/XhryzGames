use crate::safety::app_data_dir;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

const MAX_SESSIONS: usize = 12;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameSessionRecord {
    pub id: String,
    pub game_name: String,
    pub exe_name: Option<String>,
    pub started_at_iso: String,
    pub duration_seconds: u64,
    pub ram_recovered_mb: f64,
    pub timer_ms: f64,
    pub services_paused: usize,
    pub affinity_applied: bool,
    pub auto_triggered: bool,
    pub peak_gpu_temp_c: Option<f32>,
}

fn sessions_path() -> PathBuf {
    app_data_dir().join("sessions_history.json")
}

pub fn load_sessions_internal() -> Vec<GameSessionRecord> {
    if let Ok(raw) = fs::read_to_string(sessions_path()) {
        if let Ok(list) = serde_json::from_str::<Vec<GameSessionRecord>>(&raw) {
            return list;
        }
    }
    Vec::new()
}

pub fn save_session_record(mut record: GameSessionRecord) {
    if record.id.is_empty() {
        record.id = format!("sess_{}", Utc::now().timestamp_millis());
    }
    let mut list = load_sessions_internal();
    list.insert(0, record);
    if list.len() > MAX_SESSIONS {
        list.truncate(MAX_SESSIONS);
    }
    if let Ok(json) = serde_json::to_string_pretty(&list) {
        let _ = fs::write(sessions_path(), json);
    }
}

#[tauri::command]
pub fn get_game_sessions() -> Vec<GameSessionRecord> {
    load_sessions_internal()
}

#[tauri::command]
pub fn clear_game_sessions() -> Result<(), String> {
    let path = sessions_path();
    if path.exists() {
        fs::remove_file(path)
            .map_err(|e| format!("No se pudo limpiar el historial de partidas: {}", e))?;
    }
    Ok(())
}
