use crate::safety::app_data_dir;
use std::fs;
use windows::core::HSTRING;
use windows::Data::Xml::Dom::XmlDocument;
use windows::UI::Notifications::{ToastNotification, ToastNotificationManager};
use winreg::enums::*;
use winreg::RegKey;

const APP_AUMID: &str = "com.xhryzgames.app";
const ICON_BYTES: &[u8] = include_bytes!("../icons/128x128.png");

fn ensure_aumid_registered() {
    let icon_path = app_data_dir().join("toast_icon.png");
    if !icon_path.exists() {
        let _ = fs::write(&icon_path, ICON_BYTES);
    }

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let subkey = format!("Software\\Classes\\AppUserModelId\\{}", APP_AUMID);
    if let Ok((key, _)) = hkcu.create_subkey(&subkey) {
        let _ = key.set_value("DisplayName", &"XhryzGames");
        let _ = key.set_value("IconBackgroundColor", &"FF111317");
        if icon_path.exists() {
            let _ = key.set_value("IconUri", &icon_path.to_string_lossy().to_string());
        }
    }
}

pub fn notify_minimized_to_tray() {
    ensure_aumid_registered();

    let xml_str = r#"<toast duration="short"><visual><binding template="ToastGeneric"><text>XhryzGames en segundo plano</text><text>Sigue activo junto al reloj. Haz clic en el icono para volver a abrirlo.</text></binding></visual><audio silent="true"/></toast>"#;

    let Ok(doc) = XmlDocument::new() else {
        return;
    };
    if doc.LoadXml(&HSTRING::from(xml_str)).is_err() {
        return;
    }
    let Ok(toast) = ToastNotification::CreateToastNotification(&doc) else {
        return;
    };
    if let Ok(notifier) =
        ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(APP_AUMID))
    {
        let _ = notifier.Show(&toast);
    }
}
