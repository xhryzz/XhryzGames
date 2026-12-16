use windows::core::{BSTR, VARIANT};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
};
use windows::Win32::System::TaskScheduler::{
    ITaskService, TaskScheduler, TASK_CREATE_OR_UPDATE, TASK_LOGON_INTERACTIVE_TOKEN,
};
use winreg::enums::*;
use winreg::RegKey;

const TASK_NAME: &str = "XhryzGamesAutoStart";
const RUN_SUBKEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const RUN_VALUE: &str = "XhryzGames";

fn escape_xml(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn build_task_xml(exe_path: &str) -> String {
    let exe_escaped = escape_xml(exe_path);
    format!(
        r#"<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>Inicia XhryzGames minimizado en la bandeja del sistema al iniciar sesión.</Description>
    <Author>XhryzGames</Author>
  </RegistrationInfo>
  <Triggers>
    <LogonTrigger>
      <Enabled>true</Enabled>
    </LogonTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>HighestAvailable</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowHardTerminate>true</AllowHardTerminate>
    <StartWhenAvailable>false</StartWhenAvailable>
    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>
    <IdleSettings>
      <StopOnIdleEnd>false</StopOnIdleEnd>
      <RestartOnIdle>false</RestartOnIdle>
    </IdleSettings>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
    <Hidden>false</Hidden>
    <RunOnlyIfIdle>false</RunOnlyIfIdle>
    <WakeToRun>false</WakeToRun>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>7</Priority>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>{exe_escaped}</Command>
      <Arguments>--minimized</Arguments>
    </Exec>
  </Actions>
</Task>"#
    )
}

/// Runs a Task Scheduler COM action on a dedicated worker thread so COM MTA never collides with Tao's STA main thread.
fn with_task_service<T, F>(f: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(&ITaskService) -> Result<T, String> + Send + 'static,
{
    std::thread::spawn(move || unsafe {
        let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        let should_uninit = hr.is_ok();

        let result = (|| {
            let service: ITaskService =
                CoCreateInstance(&TaskScheduler, None, CLSCTX_INPROC_SERVER)
                    .map_err(|e| format!("No se pudo inicializar TaskScheduler COM: {}", e))?;
            service
                .Connect(
                    &VARIANT::default(),
                    &VARIANT::default(),
                    &VARIANT::default(),
                    &VARIANT::default(),
                )
                .map_err(|e| format!("No se pudo conectar al Programador de tareas: {}", e))?;
            f(&service)
        })();

        if should_uninit {
            CoUninitialize();
        }
        result
    })
    .join()
    .map_err(|_| "Error interno en hilo de Task Scheduler.".to_string())?
}

fn has_scheduled_task() -> bool {
    with_task_service(|svc| unsafe {
        let root = svc
            .GetFolder(&BSTR::from("\\"))
            .map_err(|e| format!("GetFolder falló: {}", e))?;
        Ok(root.GetTask(&BSTR::from(TASK_NAME)).is_ok())
    })
    .unwrap_or(false)
}

fn has_hkcu_run_entry() -> bool {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok(key) = hkcu.open_subkey_with_flags(RUN_SUBKEY, KEY_READ) {
        key.get_value::<String, _>(RUN_VALUE).is_ok()
    } else {
        false
    }
}

pub fn is_autostart_enabled_internal() -> bool {
    has_scheduled_task() || has_hkcu_run_entry()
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
        let xml = build_task_xml(&exe_str);

        // Primary path: native Task Scheduler 2.0 COM API (zero schtasks.exe spawn, supports UAC HighestAvailable!)
        let com_res = with_task_service(move |svc| unsafe {
            let root = svc
                .GetFolder(&BSTR::from("\\"))
                .map_err(|e| format!("No se pudo abrir la carpeta raíz de tareas: {}", e))?;
            root.RegisterTask(
                &BSTR::from(TASK_NAME),
                &BSTR::from(xml),
                TASK_CREATE_OR_UPDATE.0,
                &VARIANT::default(),
                &VARIANT::default(),
                TASK_LOGON_INTERACTIVE_TOKEN,
                &VARIANT::default(),
            )
            .map_err(|e| format!("RegisterTask rechazado: {}", e))?;
            Ok(())
        });

        if com_res.is_ok() {
            // Remove any fallback HKCU Run entry to avoid duplicate launches
            let hkcu = RegKey::predef(HKEY_CURRENT_USER);
            if let Ok(key) = hkcu.open_subkey_with_flags(RUN_SUBKEY, KEY_SET_VALUE) {
                let _ = key.delete_value(RUN_VALUE);
            }
            return Ok(true);
        }

        // Clean fallback: HKCU\Software\Microsoft\Windows\CurrentVersion\Run
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (key, _) = hkcu
            .create_subkey(RUN_SUBKEY)
            .map_err(|e| format!("No se pudo escribir inicio automático en el Registro: {}", e))?;
        let val = format!("\"{}\" --minimized", exe_str);
        key.set_value(RUN_VALUE, &val)
            .map_err(|e| format!("No se pudo guardar clave de inicio: {}", e))?;
        Ok(true)
    } else {
        let _ = with_task_service(|svc| unsafe {
            if let Ok(root) = svc.GetFolder(&BSTR::from("\\")) {
                let _ = root.DeleteTask(&BSTR::from(TASK_NAME), 0);
            }
            Ok(())
        });

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(key) = hkcu.open_subkey_with_flags(RUN_SUBKEY, KEY_SET_VALUE) {
            let _ = key.delete_value(RUN_VALUE);
        }
        Ok(false)
    }
}
