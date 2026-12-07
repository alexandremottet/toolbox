#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod cnc;
mod dictionary;

use serde::Deserialize;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

#[derive(Deserialize)]
struct AppEntry {
    id: String,
    name: String,
    port: u16,
}

/// Discovered by build.rs from each `<product>/web/package.json`.
const APPS_JSON: &str = include_str!(concat!(env!("OUT_DIR"), "/apps.json"));
/// Identifier of the all-in-one shell; per-app builds override it (scripts/app.mjs) and get no Apps menu.
const LAUNCHER_ID: &str = "dev.toolbox.desktop";
const LAUNCHER_DEV_PORT: u16 = 5170;

fn url_for(app: Option<&AppEntry>) -> String {
    match (app, cfg!(debug_assertions)) {
        (Some(a), true) => format!("http://localhost:{}/", a.port),
        (Some(a), false) => format!("/{}/index.html", a.id),
        (None, true) => format!("http://localhost:{LAUNCHER_DEV_PORT}/"),
        (None, false) => "/index.html".to_string(),
    }
}

fn open(handle: &AppHandle, url: &str) {
    if let Some(window) = handle.get_webview_window("main") {
        let target = serde_json::to_string(url).unwrap_or_default();
        let _ = window.eval(&format!("window.location.href = {target};"));
    }
}

/// window.print() does nothing in the macOS webview; apps call this instead (see @toolbox/platform).
#[tauri::command]
fn print_page(window: WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

/// `<a download>` is ignored by the macOS webview; apps call this instead (see @toolbox/platform).
/// Returns false when the user cancels the save dialog.
#[tauri::command]
async fn save_text_file(window: WebviewWindow, filename: String, text: String) -> Result<bool, String> {
    use tauri_plugin_dialog::DialogExt;
    let (tx, rx) = tokio::sync::oneshot::channel();
    window
        .dialog()
        .file()
        .set_parent(&window)
        .set_file_name(&filename)
        .save_file(move |path| {
            let _ = tx.send(path);
        });
    let Some(path) = rx.await.map_err(|e| e.to_string())? else {
        return Ok(false);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, text).map_err(|e| e.to_string())?;
    Ok(true)
}

fn install_apps_menu(handle: &AppHandle) -> tauri::Result<()> {
    let apps: Vec<AppEntry> = serde_json::from_str(APPS_JSON).expect("discovered apps are valid");
    let home = MenuItem::with_id(handle, "home", "Accueil", true, Some("CmdOrCtrl+Shift+H"))?;
    let separator = PredefinedMenuItem::separator(handle)?;
    let items = apps
        .iter()
        .map(|a| MenuItem::with_id(handle, format!("app:{}", a.id), &a.name, true, None::<&str>))
        .collect::<tauri::Result<Vec<_>>>()?;
    let mut refs: Vec<&dyn tauri::menu::IsMenuItem<tauri::Wry>> = vec![&home, &separator];
    refs.extend(items.iter().map(|i| i as &dyn tauri::menu::IsMenuItem<tauri::Wry>));
    let apps_menu = Submenu::with_items(handle, "Apps", true, &refs)?;

    let menu = Menu::default(handle)?;
    menu.append(&apps_menu)?;
    handle.set_menu(menu)?;

    handle.on_menu_event(move |handle, event| {
        let id = event.id().as_ref();
        if id == "home" {
            open(handle, &url_for(None));
        } else if let Some(app_id) = id.strip_prefix("app:") {
            if let Some(app) = apps.iter().find(|a| a.id == app_id) {
                open(handle, &url_for(Some(app)));
            }
        }
    });
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            print_page,
            save_text_file,
            dictionary::dictionary_root,
            dictionary::set_dictionary_root,
            dictionary::read_dictionary_file,
            cnc::cnc_send,
            cnc::cnc_snapshot,
            cnc::cnc_data_load,
            cnc::cnc_data_save,
            cnc::cnc_server_start,
            cnc::cnc_server_stop,
            cnc::cnc_server_info,
            cnc::cnc_server_settings,
            cnc::cnc_server_autostart,
            cnc::cnc_job_program,
            cnc::follow::cnc_monitor_open,
            cnc::cnc_discover
        ])
        .setup(|app| {
            app.manage(dictionary::init(app.handle()));
            app.manage(cnc::init(app.handle()));
            cnc::autostart(app.handle());
            if app.config().identifier == LAUNCHER_ID {
                install_apps_menu(app.handle())?;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                // Only the main window drives the machine; a monitor window closes freely.
                if window.label() == "main" && cnc::job_active(window.app_handle()) {
                    api.prevent_close();
                    let _ = window.app_handle().emit("cnc-close-blocked", ());
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Toolbox")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { api, .. } = event {
                if cnc::job_active(app) {
                    api.prevent_exit();
                    let _ = app.emit("cnc-close-blocked", ());
                }
            }
        });
}
