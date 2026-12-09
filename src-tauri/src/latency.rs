use serde::{Deserialize, Serialize};
use std::net::{SocketAddr, TcpStream};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[link(name = "ntdll")]
extern "system" {
    fn NtQueryTimerResolution(
        minimum_resolution: *mut u32,
        maximum_resolution: *mut u32,
        current_resolution: *mut u32,
    ) -> i32;

    fn NtSetTimerResolution(
        desired_resolution: u32,
        set_resolution: u8,
        current_resolution: *mut u32,
    ) -> i32;
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimerResolutionInfo {
    pub min_ms: f64,
    pub max_ms: f64,
    pub current_ms: f64,
    pub low_latency_locked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkPingSample {
    pub rtt_ms: f64,
    pub jitter_ms: f64,
    pub target: String,
    pub reachable: bool,
}

pub struct LatencyState {
    pub locked: Mutex<bool>,
    pub requested_100ns: Mutex<u32>,
    pub recent_rtts: Mutex<Vec<f64>>,
}

impl LatencyState {
    pub fn new() -> Self {
        Self {
            locked: Mutex::new(false),
            requested_100ns: Mutex::new(5000),
            recent_rtts: Mutex::new(Vec::new()),
        }
    }

    pub fn set_low_latency(&self, enable: bool) -> Result<TimerResolutionInfo, String> {
        let mut min_res = 0u32;
        let mut max_res = 0u32;
        let mut cur_res = 0u32;

        unsafe {
            let q = NtQueryTimerResolution(&mut min_res, &mut max_res, &mut cur_res);
            if q != 0 {
                return Err(format!(
                    "No se pudo consultar la resolución del temporizador (NTSTATUS 0x{:X}).",
                    q
                ));
            }

            // Target 0.50 ms (5000 * 100ns) or hardware minimum (max_res is the finest resolution in Windows)
            let desired = 5000u32.max(max_res);
            let mut applied = 0u32;
            let status = if enable {
                NtSetTimerResolution(desired, 1, &mut applied)
            } else {
                let prev = self
                    .requested_100ns
                    .lock()
                    .map(|g| *g)
                    .unwrap_or(desired);
                NtSetTimerResolution(prev, 0, &mut applied)
            };

            if status != 0 {
                return Err(format!(
                    "Windows rechazó el ajuste del temporizador (NTSTATUS 0x{:X}).",
                    status
                ));
            }

            if let Ok(mut guard) = self.locked.lock() {
                *guard = enable;
            }
            if enable {
                if let Ok(mut req) = self.requested_100ns.lock() {
                    *req = desired;
                }
            }

            let _ = NtQueryTimerResolution(&mut min_res, &mut max_res, &mut cur_res);
        }

        Ok(TimerResolutionInfo {
            min_ms: (min_res as f64 / 10_000.0 * 100.0).round() / 100.0,
            max_ms: (max_res as f64 / 10_000.0 * 100.0).round() / 100.0,
            current_ms: (cur_res as f64 / 10_000.0 * 100.0).round() / 100.0,
            low_latency_locked: enable,
        })
    }

    pub fn query(&self) -> TimerResolutionInfo {
        let mut min_res = 156_250u32;
        let mut max_res = 5_000u32;
        let mut cur_res = 156_250u32;
        unsafe {
            let _ = NtQueryTimerResolution(&mut min_res, &mut max_res, &mut cur_res);
        }
        let locked = self.locked.lock().map(|g| *g).unwrap_or(false);
        TimerResolutionInfo {
            min_ms: (min_res as f64 / 10_000.0 * 100.0).round() / 100.0,
            max_ms: (max_res as f64 / 10_000.0 * 100.0).round() / 100.0,
            current_ms: (cur_res as f64 / 10_000.0 * 100.0).round() / 100.0,
            low_latency_locked: locked,
        }
    }
}

impl Drop for LatencyState {
    fn drop(&mut self) {
        let _ = self.set_low_latency(false);
    }
}

#[tauri::command]
pub fn get_timer_resolution(state: tauri::State<'_, LatencyState>) -> TimerResolutionInfo {
    state.query()
}

#[tauri::command]
pub fn set_low_latency_timer(
    enable: bool,
    state: tauri::State<'_, LatencyState>,
) -> Result<TimerResolutionInfo, String> {
    state.set_low_latency(enable)
}

#[tauri::command]
pub async fn measure_network_ping(
    state: tauri::State<'_, LatencyState>,
) -> Result<NetworkPingSample, String> {
    let measurement = tokio::task::spawn_blocking(|| {
        let targets: [(&str, [u8; 4], u16); 2] = [
            ("1.1.1.1 (Cloudflare)", [1, 1, 1, 1], 443),
            ("8.8.8.8 (Google DNS)", [8, 8, 8, 8], 443),
        ];

        for (label, ip, port) in targets {
            let addr = SocketAddr::from((ip, port));
            let start = Instant::now();
            if TcpStream::connect_timeout(&addr, Duration::from_millis(1200)).is_ok() {
                let rtt = (start.elapsed().as_secs_f64() * 1000.0 * 10.0).round() / 10.0;
                return (true, label.to_string(), rtt);
            }
        }
        (false, "Sin conexión".to_string(), 0.0)
    })
    .await
    .map_err(|e| format!("Error al medir latencia de red: {}", e))?;

    let (reachable, target, rtt_ms) = measurement;
    let mut jitter_ms = 0.0;

    if reachable {
        if let Ok(mut hist) = state.recent_rtts.lock() {
            hist.push(rtt_ms);
            if hist.len() > 10 {
                hist.remove(0);
            }
            if hist.len() >= 2 {
                let mut diffs = 0.0;
                for w in hist.windows(2) {
                    diffs += (w[1] - w[0]).abs();
                }
                jitter_ms = ((diffs / (hist.len() - 1) as f64) * 10.0).round() / 10.0;
            }
        }
    }

    Ok(NetworkPingSample {
        rtt_ms,
        jitter_ms,
        target,
        reachable,
    })
}
