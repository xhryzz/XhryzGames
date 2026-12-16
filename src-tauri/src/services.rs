use std::sync::{Arc, Mutex};
use windows::core::PCWSTR;
use windows::Win32::System::Services::{
    CloseServiceHandle, ControlService, OpenSCManagerW, OpenServiceW, QueryServiceStatus,
    StartServiceW, SC_MANAGER_CONNECT, SERVICE_CONTROL_STOP, SERVICE_QUERY_STATUS, SERVICE_RUNNING,
    SERVICE_START, SERVICE_STATUS, SERVICE_STOP,
};

/// Heavy background Windows services safe to pause ONLY during an active game session,
/// then automatically restarted as soon as the game exits or XhryzGames closes.
const GAME_PAUSE_SERVICES: &[(&str, &str)] = &[
    ("wuauserv", "Windows Update"),
    ("WSearch", "Windows Search"),
    ("SysMain", "SysMain (Superfetch)"),
];

fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// Pauses running heavy Windows services and remembers ONLY the ones that were actually running.
/// Returns the human-readable names of services paused.
pub fn pause_heavy_services(paused_tracker: &Arc<Mutex<Vec<String>>>) -> Vec<String> {
    let mut paused_display = Vec::new();
    let mut paused_internal = Vec::new();

    unsafe {
        let scm = match OpenSCManagerW(None, None, SC_MANAGER_CONNECT) {
            Ok(h) if !h.is_invalid() => h,
            _ => return paused_display,
        };

        for (svc_name, label) in GAME_PAUSE_SERVICES {
            let name_w = to_wide(svc_name);
            let svc = match OpenServiceW(
                scm,
                PCWSTR(name_w.as_ptr()),
                SERVICE_QUERY_STATUS | SERVICE_STOP,
            ) {
                Ok(h) if !h.is_invalid() => h,
                _ => continue,
            };

            let mut status = SERVICE_STATUS::default();
            if QueryServiceStatus(svc, &mut status).is_ok()
                && status.dwCurrentState == SERVICE_RUNNING
            {
                let mut stop_status = SERVICE_STATUS::default();
                if ControlService(svc, SERVICE_CONTROL_STOP, &mut stop_status).is_ok() {
                    paused_internal.push((*svc_name).to_string());
                    paused_display.push((*label).to_string());
                }
            }

            let _ = CloseServiceHandle(svc);
        }

        let _ = CloseServiceHandle(scm);
    }

    if !paused_internal.is_empty() {
        if let Ok(mut guard) = paused_tracker.lock() {
            for svc in paused_internal {
                if !guard.contains(&svc) {
                    guard.push(svc);
                }
            }
        }
    }

    paused_display
}

/// Restores ONLY the services that XhryzGames previously paused.
pub fn resume_paused_services(paused_tracker: &Arc<Mutex<Vec<String>>>) -> usize {
    let to_resume: Vec<String> = if let Ok(mut guard) = paused_tracker.lock() {
        guard.drain(..).collect()
    } else {
        Vec::new()
    };

    if to_resume.is_empty() {
        return 0;
    }

    let mut resumed = 0usize;
    unsafe {
        let scm = match OpenSCManagerW(None, None, SC_MANAGER_CONNECT) {
            Ok(h) if !h.is_invalid() => h,
            _ => return 0,
        };

        for svc_name in to_resume {
            let name_w = to_wide(&svc_name);
            let svc = match OpenServiceW(scm, PCWSTR(name_w.as_ptr()), SERVICE_START) {
                Ok(h) if !h.is_invalid() => h,
                _ => continue,
            };

            if StartServiceW(svc, None).is_ok() {
                resumed += 1;
            }
            let _ = CloseServiceHandle(svc);
        }

        let _ = CloseServiceHandle(scm);
    }

    resumed
}
