use crate::safety::CREATE_NO_WINDOW;
use serde::{Deserialize, Serialize};
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use sysinfo::Components;
use windows::core::Interface;
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, IDXGIAdapter3, IDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE,
    DXGI_MEMORY_SEGMENT_GROUP_LOCAL, DXGI_QUERY_VIDEO_MEMORY_INFO,
};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct HardwareSensors {
    pub gpu_name: String,
    pub gpu_usage_percent: Option<f32>,
    pub vram_used_gb: Option<f64>,
    pub vram_total_gb: Option<f64>,
    pub gpu_temp_c: Option<f32>,
    pub cpu_temp_c: Option<f32>,
}

pub struct HardwareMonitor {
    latest: Arc<Mutex<HardwareSensors>>,
}

impl HardwareMonitor {
    pub fn new() -> Self {
        // IMPORTANT: Never call Components/DXGI/COM on the main UI thread before Tauri/tao calls OleInitialize(STA),
        // otherwise Windows returns RPC_E_CHANGED_MODE. Perform all hardware polling strictly on a worker thread.
        let latest = Arc::new(Mutex::new(HardwareSensors::default()));
        let bg = Arc::clone(&latest);

        std::thread::spawn(move || loop {
            let snapshot = sample_hardware_once();
            if let Ok(mut guard) = bg.lock() {
                *guard = snapshot;
            }
            std::thread::sleep(Duration::from_millis(2500));
        });

        Self { latest }
    }

    pub fn snapshot(&self) -> HardwareSensors {
        self.latest
            .lock()
            .map(|g| g.clone())
            .unwrap_or_default()
    }
}

/// Queries the primary hardware GPU via DXGI (works on NVIDIA, AMD, and Intel integrated GPUs).
fn query_dxgi_gpu() -> Option<(String, Option<f64>, Option<f64>)> {
    unsafe {
        let factory: IDXGIFactory1 = CreateDXGIFactory1().ok()?;
        let mut best: Option<(String, u64, Option<u64>)> = None;

        let mut idx = 0u32;
        while let Ok(adapter1) = factory.EnumAdapters1(idx) {
            idx += 1;
            let desc = match adapter1.GetDesc1() {
                Ok(d) => d,
                Err(_) => continue,
            };
            // Skip Microsoft Basic Render Driver (software adapter)
            if (desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32) != 0 {
                continue;
            }

            let raw_name = String::from_utf16_lossy(
                &desc.Description[..desc
                    .Description
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(desc.Description.len())],
            )
            .trim()
            .to_string();

            let dedicated_bytes = desc.DedicatedVideoMemory as u64;
            let shared_bytes = desc.SharedSystemMemory as u64;
            let is_integrated = dedicated_bytes < 512 * 1024 * 1024;
            let (total_vram_bytes, current_usage) = if let Ok(adapter3) = adapter1.cast::<IDXGIAdapter3>() {
                let mut local_info = DXGI_QUERY_VIDEO_MEMORY_INFO::default();
                let local_ok = adapter3
                    .QueryVideoMemoryInfo(0, DXGI_MEMORY_SEGMENT_GROUP_LOCAL, &mut local_info)
                    .is_ok();
                if is_integrated {
                    let mut non_local = DXGI_QUERY_VIDEO_MEMORY_INFO::default();
                    let nl_ok = adapter3
                        .QueryVideoMemoryInfo(
                            0,
                            windows::Win32::Graphics::Dxgi::DXGI_MEMORY_SEGMENT_GROUP_NON_LOCAL,
                            &mut non_local,
                        )
                        .is_ok();
                    let used = (if local_ok { local_info.CurrentUsage } else { 0 })
                        .saturating_add(if nl_ok { non_local.CurrentUsage } else { 0 });
                    let total = if nl_ok && non_local.Budget > 0 {
                        non_local.Budget.saturating_add(dedicated_bytes)
                    } else {
                        shared_bytes.saturating_add(dedicated_bytes)
                    };
                    (total, Some(used))
                } else {
                    (
                        dedicated_bytes,
                        if local_ok { Some(local_info.CurrentUsage) } else { None },
                    )
                }
            } else {
                (
                    if is_integrated {
                        shared_bytes.saturating_add(dedicated_bytes)
                    } else {
                        dedicated_bytes
                    },
                    None,
                )
            };

            // Prefer discrete / largest dedicated VRAM adapter
            let should_replace = match &best {
                None => true,
                Some((_, best_vram, _)) => dedicated_bytes > *best_vram,
            };
            if should_replace && !raw_name.is_empty() {
                best = Some((raw_name, total_vram_bytes, current_usage));
            }
        }

        best.map(|(name, total_b, used_b)| {
            const GB: f64 = 1024.0 * 1024.0 * 1024.0;
            let total_gb = if total_b > 0 {
                Some(((total_b as f64 / GB) * 100.0).round() / 100.0)
            } else {
                None
            };
            let used_gb = used_b.map(|u| ((u as f64 / GB) * 100.0).round() / 100.0);
            (name, used_gb, total_gb)
        })
    }
}

/// Fast-path NVIDIA telemetry via nvidia-smi (exact GPU %, VRAM used/total, GPU °C).
fn query_nvidia_smi() -> Option<(String, f32, f64, f64, f32)> {
    let out = Command::new("nvidia-smi")
        .args([
            "--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu",
            "--format=csv,noheader,nounits",
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let line = text.lines().next()?.trim();
    let parts: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
    if parts.len() < 5 {
        return None;
    }
    let name = parts[0].to_string();
    let util = parts[1].parse::<f32>().ok()?.clamp(0.0, 100.0);
    let used_mb = parts[2].parse::<f64>().ok()?;
    let total_mb = parts[3].parse::<f64>().ok()?;
    let temp = parts[4].parse::<f32>().ok()?;

    let used_gb = ((used_mb / 1024.0) * 100.0).round() / 100.0;
    let total_gb = ((total_mb / 1024.0) * 100.0).round() / 100.0;
    Some((name, (util * 10.0).round() / 10.0, used_gb, total_gb, temp.round()))
}

/// Universal Windows 10/11 GPU 3D engine utilization fallback (AMD / Intel iGPU).
fn query_windows_gpu_usage_fallback() -> Option<f32> {
    let script = "(Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples | Measure-Object -Property CookedValue -Sum | Select-Object -ExpandProperty Sum";
    let out = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let raw = String::from_utf8_lossy(&out.stdout)
        .trim()
        .replace(',', ".");
    let val = raw.parse::<f32>().ok()?;
    if val.is_finite() {
        Some((val.clamp(0.0, 100.0) * 10.0).round() / 10.0)
    } else {
        None
    }
}

/// Reads real CPU/motherboard temperature via sysinfo Components or Windows ACPI thermal zones.
/// Returns None if hardware does not expose thermal sensors (never fakes data).
fn query_cpu_temperature() -> Option<f32> {
    let components = Components::new_with_refreshed_list();
    let mut best: Option<f32> = None;
    for c in components.list() {
        if let Some(t) = c.temperature() {
            if t > 10.0 && t < 120.0 {
                let label = c.label().to_lowercase();
                if label.contains("cpu") || label.contains("core") || label.contains("package") {
                    return Some(t.round());
                }
                if best.is_none() {
                    best = Some(t.round());
                }
            }
        }
    }
    if best.is_some() {
        return best;
    }

    // Fallback: Windows ACPI ThermalZone (requires Admin, which XhryzGames has)
    let script = "Get-CimInstance -Namespace root/WMI -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty CurrentTemperature";
    let out = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let raw = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let tenths_kelvin = raw.parse::<f32>().ok()?;
    let celsius = (tenths_kelvin / 10.0) - 273.15;
    if celsius > 15.0 && celsius < 115.0 {
        Some(celsius.round())
    } else {
        None
    }
}

pub fn sample_hardware_once() -> HardwareSensors {
    let cpu_temp_c = query_cpu_temperature();

    if let Some((name, util, used_gb, total_gb, gpu_temp)) = query_nvidia_smi() {
        return HardwareSensors {
            gpu_name: name,
            gpu_usage_percent: Some(util),
            vram_used_gb: Some(used_gb),
            vram_total_gb: Some(total_gb),
            gpu_temp_c: Some(gpu_temp),
            cpu_temp_c,
        };
    }

    let (gpu_name, vram_used_gb, vram_total_gb) = query_dxgi_gpu()
        .unwrap_or_else(|| ("Adaptador gráfico Windows".to_string(), None, None));
    let gpu_usage_percent = query_windows_gpu_usage_fallback();

    HardwareSensors {
        gpu_name,
        gpu_usage_percent,
        vram_used_gb,
        vram_total_gb,
        gpu_temp_c: None,
        cpu_temp_c,
    }
}
