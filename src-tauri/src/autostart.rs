use crate::safety::CREATE_NO_WINDOW;
use std::os::windows::process::CommandExt;
use std::process::Command;

const TASK_NAME: &str = "XhryzGamesAutoStart";

pub fn is_autostart_enabled_internal() -> bool {
    Command::new("schtasks")
        .args(["/Query", "/TN", TASK_NAME])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

#[tauri::command]
pub fn get_autostart_enabled() -> bool {
    is_autostart_enabled_internal()
}

#[tauri::command]
pub fn set_autostart_enabled(enable: bool) -> Result<bool, String> {
    if enable {
        let exe = std::env::current_exe()
            .map_err(|e| format!("No se pudo obtener la ruta del ejecutable: {}", e))?;
        let exe_str = exe.to_string_lossy().to_string();
        // Elevated apps (requireAdministrator) need a HIGHEST Scheduled Task to start silently on logon
        let task_cmd = format!("\"{}\" --minimized", exe_str);
        let out = Command::new("schtasks")
            .args([
                "/Create",
                "/TN",
                TASK_NAME,
                "/TR",
                &task_cmd,
                "/SC",
                "ONLOGON",
                "/RL",
                "HIGHEST",
                "/F",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("No se pudo ejecutar schtasks: {}", e))?;

        if !out.status.success() {
            let err_text = crate::safety::decode_windows_oem(&out.stderr);
            return Err(format!(
                "No se pudo activar el inicio con Windows (requiere permisos de Administrador): {}",
                err_text.trim()
            ));
        }
        Ok(true)
    } else {
        let _ = Command::new("schtasks")
            .args(["/Delete", "/TN", TASK_NAME, "/F"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        Ok(false)
    }
}
