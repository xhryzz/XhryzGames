use crate::safety::CREATE_NO_WINDOW;
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::Write;
use std::os::windows::process::CommandExt;
use std::process::Command;
use tauri::{AppHandle, Emitter};
use windows::core::PCWSTR;
use windows::Win32::Networking::WinHttp::{
    WinHttpAddRequestHeaders, WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
    WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
    WinHttpSendRequest, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_ADDREQ_FLAG_ADD,
    WINHTTP_FLAG_SECURE, WINHTTP_QUERY_CONTENT_LENGTH, WINHTTP_QUERY_FLAG_NUMBER,
    WINHTTP_QUERY_STATUS_CODE,
};

const REPO_LATEST_API_HOST: &str = "api.github.com";
const REPO_LATEST_API_PATH: &str = "/repos/xhryzz/XhryzGames/releases/latest";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub update_available: bool,
    pub mandatory: bool,
    pub current_version: String,
    pub latest_version: String,
    pub release_notes: String,
    pub download_url: String,
    pub asset_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateProgressEvent {
    pub percent: u8,
    pub downloaded_mb: f64,
    pub total_mb: f64,
}

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    body: Option<String>,
    assets: Vec<GitHubAsset>,
}

#[derive(Debug, Deserialize)]
struct GitHubAsset {
    name: String,
    browser_download_url: String,
}

fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

pub fn parse_semver(raw: &str) -> (u32, u32, u32) {
    let cleaned = raw.trim().trim_start_matches(['v', 'V']);
    let mut parts = cleaned
        .split(['.', '-'])
        .filter_map(|p| p.parse::<u32>().ok());
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

fn split_https_url(url: &str) -> Result<(String, String), String> {
    let rest = url
        .strip_prefix("https://")
        .ok_or_else(|| "Solo se permiten descargas HTTPS seguras.".to_string())?;
    let (host, path) = match rest.find('/') {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, "/"),
    };
    let host_lower = host.to_lowercase();
    let allowed = host_lower == "github.com"
        || host_lower == "api.github.com"
        || host_lower.ends_with(".githubusercontent.com");
    if !allowed {
        return Err("Origen de actualización no autorizado.".to_string());
    }
    Ok((host.to_string(), path.to_string()))
}

fn winhttp_get_bytes(host: &str, path: &str) -> Result<Vec<u8>, String> {
    unsafe {
        let ua = to_wide("XhryzGames-Updater/3.1");
        let h_session = WinHttpOpen(
            PCWSTR(ua.as_ptr()),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        );
        if h_session.is_null() {
            return Err("No se pudo iniciar WinHTTP.".to_string());
        }

        let host_w = to_wide(host);
        let h_connect = WinHttpConnect(h_session, PCWSTR(host_w.as_ptr()), 443, 0);
        if h_connect.is_null() {
            let _ = WinHttpCloseHandle(h_session);
            return Err("No se pudo conectar con GitHub.".to_string());
        }

        let verb_w = to_wide("GET");
        let path_w = to_wide(path);
        let h_request = WinHttpOpenRequest(
            h_connect,
            PCWSTR(verb_w.as_ptr()),
            PCWSTR(path_w.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            std::ptr::null(),
            WINHTTP_FLAG_SECURE,
        );
        if h_request.is_null() {
            let _ = WinHttpCloseHandle(h_connect);
            let _ = WinHttpCloseHandle(h_session);
            return Err("No se pudo abrir petición HTTPS.".to_string());
        }

        let headers_w = to_wide("Accept: application/vnd.github+json\r\n");
        let _ = WinHttpAddRequestHeaders(h_request, &headers_w[..headers_w.len() - 1], WINHTTP_ADDREQ_FLAG_ADD);

        let sent = WinHttpSendRequest(h_request, None, None, 0, 0, 0).is_ok()
            && WinHttpReceiveResponse(h_request, std::ptr::null_mut()).is_ok();
        if !sent {
            let _ = WinHttpCloseHandle(h_request);
            let _ = WinHttpCloseHandle(h_connect);
            let _ = WinHttpCloseHandle(h_session);
            return Err("Sin conexión con el servidor de actualizaciones.".to_string());
        }

        let mut status_code: u32 = 0;
        let mut status_size = std::mem::size_of::<u32>() as u32;
        let _ = WinHttpQueryHeaders(
            h_request,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            PCWSTR::null(),
            Some(&mut status_code as *mut u32 as *mut core::ffi::c_void),
            &mut status_size,
            std::ptr::null_mut(),
        );

        let mut body = Vec::new();
        loop {
            let mut available: u32 = 0;
            if WinHttpQueryDataAvailable(h_request, &mut available).is_err() || available == 0 {
                break;
            }
            let mut chunk = vec![0u8; available as usize];
            let mut read: u32 = 0;
            if WinHttpReadData(
                h_request,
                chunk.as_mut_ptr() as *mut core::ffi::c_void,
                available,
                &mut read,
            )
            .is_err()
                || read == 0
            {
                break;
            }
            body.extend_from_slice(&chunk[..read as usize]);
        }

        let _ = WinHttpCloseHandle(h_request);
        let _ = WinHttpCloseHandle(h_connect);
        let _ = WinHttpCloseHandle(h_session);

        if status_code < 200 || status_code >= 300 {
            return Err(format!("GitHub respondió con estado HTTP {}.", status_code));
        }

        Ok(body)
    }
}

fn winhttp_download_file(
    url: &str,
    dest_path: &std::path::Path,
    app: &AppHandle,
) -> Result<(), String> {
    let (host, path) = split_https_url(url)?;

    unsafe {
        let ua = to_wide("XhryzGames-Updater/3.1");
        let h_session = WinHttpOpen(
            PCWSTR(ua.as_ptr()),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        );
        if h_session.is_null() {
            return Err("No se pudo iniciar WinHTTP.".to_string());
        }

        let host_w = to_wide(&host);
        let h_connect = WinHttpConnect(h_session, PCWSTR(host_w.as_ptr()), 443, 0);
        if h_connect.is_null() {
            let _ = WinHttpCloseHandle(h_session);
            return Err("No se pudo conectar con GitHub Releases.".to_string());
        }

        let verb_w = to_wide("GET");
        let path_w = to_wide(&path);
        let h_request = WinHttpOpenRequest(
            h_connect,
            PCWSTR(verb_w.as_ptr()),
            PCWSTR(path_w.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            std::ptr::null(),
            WINHTTP_FLAG_SECURE,
        );
        if h_request.is_null() {
            let _ = WinHttpCloseHandle(h_connect);
            let _ = WinHttpCloseHandle(h_session);
            return Err("No se pudo preparar la descarga.".to_string());
        }

        let ok = WinHttpSendRequest(h_request, None, None, 0, 0, 0).is_ok()
            && WinHttpReceiveResponse(h_request, std::ptr::null_mut()).is_ok();
        if !ok {
            let _ = WinHttpCloseHandle(h_request);
            let _ = WinHttpCloseHandle(h_connect);
            let _ = WinHttpCloseHandle(h_session);
            return Err("No se pudo descargar el instalador de actualización.".to_string());
        }

        let mut total_bytes: u32 = 0;
        let mut len_size = std::mem::size_of::<u32>() as u32;
        let _ = WinHttpQueryHeaders(
            h_request,
            WINHTTP_QUERY_CONTENT_LENGTH | WINHTTP_QUERY_FLAG_NUMBER,
            PCWSTR::null(),
            Some(&mut total_bytes as *mut u32 as *mut core::ffi::c_void),
            &mut len_size,
            std::ptr::null_mut(),
        );

        let mut file = File::create(dest_path)
            .map_err(|e| format!("No se pudo crear el archivo temporal: {}", e))?;

        let mut downloaded: u64 = 0;
        let mut last_percent: u8 = 255;

        loop {
            let mut available: u32 = 0;
            if WinHttpQueryDataAvailable(h_request, &mut available).is_err() || available == 0 {
                break;
            }
            let chunk_size = available.min(65536);
            let mut buf = vec![0u8; chunk_size as usize];
            let mut read: u32 = 0;
            if WinHttpReadData(
                h_request,
                buf.as_mut_ptr() as *mut core::ffi::c_void,
                chunk_size,
                &mut read,
            )
            .is_err()
                || read == 0
            {
                break;
            }
            file.write_all(&buf[..read as usize])
                .map_err(|e| format!("Error escribiendo instalador: {}", e))?;
            downloaded += read as u64;

            let percent = if total_bytes > 0 {
                ((downloaded as f64 / total_bytes as f64) * 100.0).min(100.0) as u8
            } else {
                50
            };
            if percent != last_percent {
                last_percent = percent;
                let _ = app.emit(
                    "update-progress",
                    UpdateProgressEvent {
                        percent,
                        downloaded_mb: ((downloaded as f64 / (1024.0 * 1024.0)) * 100.0).round()
                            / 100.0,
                        total_mb: ((total_bytes as f64 / (1024.0 * 1024.0)) * 100.0).round()
                            / 100.0,
                    },
                );
            }
        }

        let _ = file.flush();
        let _ = WinHttpCloseHandle(h_request);
        let _ = WinHttpCloseHandle(h_connect);
        let _ = WinHttpCloseHandle(h_session);

        if downloaded < 100_000 {
            return Err("El instalador descargado parece incompleto.".to_string());
        }
        Ok(())
    }
}

pub fn check_for_update_sync() -> Result<UpdateInfo, String> {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let bytes = winhttp_get_bytes(REPO_LATEST_API_HOST, REPO_LATEST_API_PATH)?;
    let release: GitHubRelease = serde_json::from_slice(&bytes)
        .map_err(|e| format!("Respuesta inválida de GitHub Releases: {}", e))?;

    let latest_clean = release.tag_name.trim_start_matches(['v', 'V']).to_string();
    let is_newer = parse_semver(&latest_clean) > parse_semver(&current);

    let setup_asset = release
        .assets
        .iter()
        .find(|a| a.name.to_lowercase().ends_with("-setup.exe"))
        .or_else(|| {
            release
                .assets
                .iter()
                .find(|a| a.name.to_lowercase().ends_with(".exe"))
        });

    let (download_url, asset_name) = match setup_asset {
        Some(a) => (a.browser_download_url.clone(), a.name.clone()),
        None => (String::new(), String::new()),
    };

    Ok(UpdateInfo {
        update_available: is_newer && !download_url.is_empty(),
        mandatory: is_newer && !download_url.is_empty(),
        current_version: current,
        latest_version: latest_clean,
        release_notes: release.body.unwrap_or_default(),
        download_url,
        asset_name,
    })
}

#[tauri::command]
pub async fn check_for_update() -> Result<UpdateInfo, String> {
    tokio::task::spawn_blocking(check_for_update_sync)
        .await
        .map_err(|e| format!("Error comprobando actualizaciones: {}", e))?
}

#[tauri::command]
pub async fn install_mandatory_update(
    download_url: String,
    version: String,
    app: AppHandle,
) -> Result<(), String> {
    let safe_ver: String = version
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '.')
        .collect();
    let dest = std::env::temp_dir().join(format!("XhryzGames_Update_{}.exe", safe_ver));
    let dest_clone = dest.clone();
    let app_clone = app.clone();

    tokio::task::spawn_blocking(move || winhttp_download_file(&download_url, &dest_clone, &app_clone))
        .await
        .map_err(|e| format!("Error durante la descarga: {}", e))??;

    // 100% silent NSIS upgrade + automatic relaunch via hidden PowerShell handoff (zero wizard clicks!)
    let dest_str = dest.to_string_lossy().replace('\'', "''");
    let current_exe_str = std::env::current_exe()
        .map(|p| p.to_string_lossy().replace('\'', "''"))
        .unwrap_or_default();

    let handoff_script = format!(
        "Start-Sleep -Seconds 1; \
         $p = Start-Process -FilePath '{dest_str}' -ArgumentList '/S' -Wait -PassThru; \
         Start-Sleep -Milliseconds 600; \
         $candidates = @(\
           (Join-Path $env:LOCALAPPDATA 'XhryzGames\\xhryzgames.exe'),\
           (Join-Path $env:LOCALAPPDATA 'Programs\\XhryzGames\\xhryzgames.exe'),\
           'C:\\Program Files\\XhryzGames\\xhryzgames.exe',\
           '{current_exe_str}'\
         ); \
         $target = $candidates | Where-Object {{ $_ -and (Test-Path $_) }} | Select-Object -First 1; \
         Remove-Item -LiteralPath '{dest_str}' -Force -ErrorAction SilentlyContinue; \
         if ($target) {{ Start-Process -FilePath $target }}"
    );

    Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            &handoff_script,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("No se pudo iniciar la actualización silenciosa: {}", e))?;

    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(250));
        app.exit(0);
    });

    Ok(())
}
