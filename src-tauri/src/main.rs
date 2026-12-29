#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

const RELEASE_API_URL: &str =
    "https://api.github.com/repos/Ryuk1503/Haikyuu-Vocaba-Break/releases/latest";
const ASSET_NAME: &str = "Haikyuu.Vocaba.Break.exe";

#[derive(Serialize)]
struct UpdateInfo {
    available: bool,
    download_url: String,
    remote_sha256: String,
    local_sha256: String,
    size_bytes: u64,
}

fn sha256_file(path: &Path) -> Result<String, String> {
    let mut f = File::open(path).map_err(|e| format!("Không mở được file: {e}"))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = f.read(&mut buf).map_err(|e| format!("Lỗi đọc file: {e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    let digest = hasher.finalize();
    Ok(digest.iter().map(|b| format!("{:02x}", b)).collect())
}

fn old_backup_path(exe_path: &Path) -> PathBuf {
    let mut os = exe_path.as_os_str().to_os_string();
    os.push(".old");
    PathBuf::from(os)
}

fn new_download_path(exe_path: &Path) -> PathBuf {
    let mut os = exe_path.as_os_str().to_os_string();
    os.push(".new");
    PathBuf::from(os)
}

fn cleanup_old_binary() {
    if let Ok(cur) = std::env::current_exe() {
        let old = old_backup_path(&cur);
        if old.exists() {
            let _ = fs::remove_file(&old);
        }
        let tmp = new_download_path(&cur);
        if tmp.exists() {
            let _ = fs::remove_file(&tmp);
        }
    }
}

#[tauri::command]
fn exit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
async fn check_for_update() -> Result<UpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let cur_exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let local_sha256 = sha256_file(&cur_exe)?;

        let agent = ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(5))
            .timeout_read(Duration::from_secs(10))
            .build();

        let resp = agent
            .get(RELEASE_API_URL)
            .set("User-Agent", "Haikyuu-Vobaca-Break-Desktop")
            .set("Accept", "application/vnd.github+json")
            .call()
            .map_err(|e| format!("Không kiểm tra được bản mới: {e}"))?;

        let json: serde_json::Value = resp
            .into_json()
            .map_err(|e| format!("Lỗi đọc dữ liệu Release: {e}"))?;

        let assets = json
            .get("assets")
            .and_then(|v| v.as_array())
            .ok_or_else(|| "Không tìm thấy tệp trong Release.".to_string())?;

        let asset = assets
            .iter()
            .find(|a| {
                a.get("name")
                    .and_then(|n| n.as_str())
                    .map(|n| n.eq_ignore_ascii_case(ASSET_NAME) || n.to_lowercase().ends_with(".exe"))
                    .unwrap_or(false)
            })
            .ok_or_else(|| "Không tìm thấy bản .exe trên Release.".to_string())?;

        let download_url = asset
            .get("browser_download_url")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let remote_sha256 = asset
            .get("digest")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim_start_matches("sha256:")
            .to_lowercase();

        let size_bytes = asset.get("size").and_then(|v| v.as_u64()).unwrap_or(0);

        let available = !download_url.is_empty()
            && !remote_sha256.is_empty()
            && remote_sha256 != local_sha256;

        Ok(UpdateInfo {
            available,
            download_url,
            remote_sha256,
            local_sha256,
            size_bytes,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn install_update(
    app: tauri::AppHandle,
    download_url: String,
    expected_sha256: String,
) -> Result<(), String> {
    if !download_url.starts_with("https://github.com/Ryuk1503/Haikyuu-Vocaba-Break/releases/download/") {
        return Err("Đường dẫn cập nhật không hợp lệ.".to_string());
    }

    let cur_exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let cur_clone = cur_exe.clone();
    let expected = expected_sha256.trim().to_lowercase();
    if expected.len() != 64 || !expected.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Thiếu mã kiểm tra toàn vẹn SHA-256 hợp lệ.".to_string());
    }

    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let tmp_path = new_download_path(&cur_clone);
        let old_path = old_backup_path(&cur_clone);

        let agent = ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(10))
            .timeout_read(Duration::from_secs(120))
            .build();

        let resp = agent
            .get(&download_url)
            .set("User-Agent", "Haikyuu-Vobaca-Break-Desktop")
            .call()
            .map_err(|e| format!("Tải bản cập nhật thất bại: {e}"))?;

        let mut reader = resp.into_reader();
        let mut out = File::create(&tmp_path)
            .map_err(|e| format!("Không ghi được tệp tạm (hãy đặt game ngoài Program Files): {e}"))?;

        io::copy(&mut reader, &mut out).map_err(|e| format!("Lỗi tải dữ liệu: {e}"))?;
        out.flush().map_err(|e| format!("Lỗi lưu tệp: {e}"))?;
        drop(out);

        let actual = sha256_file(&tmp_path)?;
        if actual != expected {
            let _ = fs::remove_file(&tmp_path);
            return Err("Tệp tải về bị lỗi kiểm tra SHA-256.".to_string());
        }

        if old_path.exists() {
            let _ = fs::remove_file(&old_path);
        }

        // Windows allows renaming a running executable so the updated binary can take its place
        fs::rename(&cur_clone, &old_path)
            .map_err(|e| format!("Không đổi tên được bản cũ: {e}"))?;

        if let Err(e) = fs::rename(&tmp_path, &cur_clone) {
            let _ = fs::rename(&old_path, &cur_clone);
            return Err(format!("Không thay thế được bản mới: {e}"));
        }

        let _ = Command::new(&cur_clone).spawn();
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())??;

    app.exit(0);
    Ok(())
}

fn main() {
    cleanup_old_binary();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            exit_app,
            check_for_update,
            install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running HAIKYU!! VOBACA!! BREAK desktop app");
}
