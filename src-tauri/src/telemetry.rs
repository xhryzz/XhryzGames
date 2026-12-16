use crate::hardware::HardwareMonitor;
use crate::safety::{get_active_power_plan, is_elevated};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use sysinfo::{CpuRefreshKind, MemoryRefreshKind, ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System};
use tauri::State;

pub struct TelemetryState {
    pub system: Mutex<System>,
    pub cached_power: Mutex<(Instant, String, String)>,
    pub hardware: Arc<HardwareMonitor>,
}

impl TelemetryState {
    pub fn new() -> Self {
        let mut sys = System::new_with_specifics(
            RefreshKind::nothing()
                .with_cpu(CpuRefreshKind::everything())
                .with_memory(MemoryRefreshKind::everything())
                .with_processes(ProcessRefreshKind::nothing()),
        );
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let (guid, name) = get_active_power_plan();
        Self {
            system: Mutex::new(sys),
            cached_power: Mutex::new((Instant::now(), guid, name)),
            hardware: Arc::new(HardwareMonitor::new()),
        }
    }

    pub fn invalidate_power_cache(&self) {
        if let Ok(mut guard) = self.cached_power.lock() {
            let (guid, name) = get_active_power_plan();
            *guard = (Instant::now(), guid, name);
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TelemetrySnapshot {
    pub cpu_usage_percent: f32,
    pub cpu_name: String,
    pub cpu_cores_physical: usize,
    pub cpu_cores_logical: usize,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub ram_free_gb: f64,
    pub ram_usage_percent: f32,
    pub process_count: usize,
    pub uptime_seconds: u64,
    pub active_power_plan_name: String,
    pub active_power_plan_guid: String,
    pub is_admin: bool,
    pub gpu_name: String,
    pub gpu_usage_percent: Option<f32>,
    pub vram_used_gb: Option<f64>,
    pub vram_total_gb: Option<f64>,
    pub gpu_temp_c: Option<f32>,
    pub cpu_temp_c: Option<f32>,
}

#[tauri::command]
pub fn get_telemetry(state: State<'_, TelemetryState>) -> Result<TelemetrySnapshot, String> {
    let mut sys = state
        .system
        .lock()
        .map_err(|_| "No se pudo bloquear el estado de telemetría.".to_string())?;

    sys.refresh_cpu_usage();
    sys.refresh_memory();
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing(),
    );

    let cpu_usage = (sys.global_cpu_usage() * 10.0).round() / 10.0;
    let cpu_name = sys
        .cpus()
        .first()
        .map(|c| c.brand().trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Procesador Windows".to_string());
    let cpu_cores_logical = sys.cpus().len();
    let cpu_cores_physical = sys.physical_core_count().unwrap_or(cpu_cores_logical);

    const GB: f64 = 1024.0 * 1024.0 * 1024.0;
    let total_bytes = sys.total_memory() as f64;
    let used_bytes = sys.used_memory() as f64;
    let available_bytes = sys.available_memory() as f64;

    let ram_total_gb = (total_bytes / GB * 100.0).round() / 100.0;
    let ram_used_gb = (used_bytes / GB * 100.0).round() / 100.0;
    let ram_free_gb = (available_bytes / GB * 100.0).round() / 100.0;
    let ram_usage_percent = if total_bytes > 0.0 {
        (((used_bytes / total_bytes) * 1000.0).round() / 10.0) as f32
    } else {
        0.0
    };

    let process_count = sys.processes().len();
    let uptime_seconds = System::uptime();

    // Refresh power plan every 5 seconds max so polling telemetry stays ultra-lightweight
    let (active_power_plan_guid, active_power_plan_name) = {
        let mut guard = state
            .cached_power
            .lock()
            .map_err(|_| "Error de caché de energía".to_string())?;
        if guard.0.elapsed() > Duration::from_secs(5) {
            let (guid, name) = get_active_power_plan();
            *guard = (Instant::now(), guid, name);
        }
        (guard.1.clone(), guard.2.clone())
    };

    let hw = state.hardware.snapshot();

    Ok(TelemetrySnapshot {
        cpu_usage_percent: cpu_usage.clamp(0.0, 100.0),
        cpu_name,
        cpu_cores_physical,
        cpu_cores_logical,
        ram_used_gb,
        ram_total_gb,
        ram_free_gb,
        ram_usage_percent: ram_usage_percent.clamp(0.0, 100.0),
        process_count,
        uptime_seconds,
        active_power_plan_name,
        active_power_plan_guid,
        is_admin: is_elevated(),
        gpu_name: hw.gpu_name,
        gpu_usage_percent: hw.gpu_usage_percent,
        vram_used_gb: hw.vram_used_gb,
        vram_total_gb: hw.vram_total_gb,
        gpu_temp_c: hw.gpu_temp_c,
        cpu_temp_c: hw.cpu_temp_c,
    })
}
