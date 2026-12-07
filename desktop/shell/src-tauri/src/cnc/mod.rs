//! CNC hub: GRBL serial link owned by the desktop app, shared with the webview (IPC) and phones (LAN server).

mod auth;
mod discovery;
pub mod follow;
mod gcode;
mod hub;
mod protocol;
mod runs;
mod server;
mod settings;
mod store;

use hub::Hub;
use protocol::{ClientMsg, HubMsg, HubSnapshot, JobProgram, JobState, Revisioned, ServerInfo};
use settings::{HubSettings, Settings};
use serde_json::Value;
use std::path::Path;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};

pub struct Cnc {
    hub: Arc<Hub>,
    server: tokio::sync::Mutex<Option<server::Running>>,
    advert: std::sync::Mutex<Option<discovery::Advert>>,
    settings: Settings,
}

/// Where the cnc app is served: `/cnc/` in the all-in-one shell, `/` in its own build.
fn base_for(identifier: &str) -> &'static str {
    if identifier == crate::LAUNCHER_ID { "/cnc/" } else { "/" }
}

pub fn init(app: &AppHandle) -> Cnc {
    let exe = std::env::current_exe().ok();
    let dir = store::data_dir(exe.as_deref(), app.path().app_data_dir().ok());
    let handle = app.clone();
    let awake = keep_awake_worker();
    let sink: hub::Sink = Box::new(move |m| {
        if let HubMsg::Job { job } = m {
            let _ = awake.send(is_active(job.state));
        }
        let _ = handle.emit("cnc", m);
    });
    Cnc { hub: Hub::new(store::Store::open(dir.clone()), runs::Runs::open(dir.clone()), sink), server: Default::default(), advert: Default::default(), settings: Settings::open(dir) }
}

/// Starts the LAN server at launch when the user asked for it; call once the state is managed.
pub fn autostart(app: &AppHandle) {
    if !app.state::<Cnc>().settings.get().autostart {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let _ = start_server(&app, &app.state::<Cnc>()).await;
    });
}

fn is_active(state: JobState) -> bool {
    matches!(state, JobState::Running | JobState::Paused)
}

/// True while a job streams; the app must not quit then (window close, Cmd+Q).
pub fn job_active(app: &AppHandle) -> bool {
    app.try_state::<Cnc>().is_some_and(|c| is_active(c.hub.snapshot().job.state))
}

/// Holds an OS keep-awake assertion while a job runs; own thread since Windows' is per-thread.
fn keep_awake_worker() -> std::sync::mpsc::Sender<bool> {
    let (tx, rx) = std::sync::mpsc::channel::<bool>();
    std::thread::spawn(move || {
        let mut held: Option<keepawake::KeepAwake> = None;
        for want in rx {
            if want && held.is_none() {
                held = keepawake::Builder::default().idle(true).sleep(true).reason("CNC job running").app_name("Toolbox").create().ok();
            } else if !want {
                held = None;
            }
        }
    });
    tx
}

#[tauri::command]
pub fn cnc_send(cnc: State<Cnc>, msg: ClientMsg) {
    cnc.hub.submit(msg);
}

#[tauri::command]
pub fn cnc_snapshot(cnc: State<Cnc>) -> HubSnapshot {
    cnc.hub.snapshot()
}

#[tauri::command]
pub fn cnc_data_load(cnc: State<Cnc>) -> Revisioned {
    cnc.hub.load_data()
}

#[tauri::command(async)]
pub fn cnc_data_save(cnc: State<Cnc>, rev: u64, data: Value) -> Result<u64, String> {
    cnc.hub.save_data(rev, data).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cnc_job_program(cnc: State<Cnc>) -> JobProgram {
    cnc.hub.job_program()
}

#[tauri::command]
pub fn cnc_server_settings(cnc: State<Cnc>) -> HubSettings {
    cnc.settings.get()
}

#[tauri::command]
pub fn cnc_server_autostart(cnc: State<Cnc>, on: bool) {
    cnc.settings.set_autostart(on);
}

#[tauri::command]
pub async fn cnc_server_start(app: AppHandle, cnc: State<'_, Cnc>) -> Result<ServerInfo, String> {
    start_server(&app, &cnc).await
}

async fn start_server(app: &AppHandle, cnc: &Cnc) -> Result<ServerInfo, String> {
    let mut slot = cnc.server.lock().await;
    if let Some(running) = slot.as_ref() {
        return Ok(running.info.clone());
    }
    let identifier = app.config().identifier.clone();
    let base = base_for(&identifier);
    let assets = if cfg!(debug_assertions) {
        server::Assets::Dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../cnc/web/dist"))
    } else {
        server::Assets::Bundled { app: app.clone(), prefix: base.trim_start_matches('/').to_string() }
    };
    let running = server::start(cnc.hub.clone(), assets, base.to_string(), cnc.settings.get().monitor_code).await.map_err(|e| e.to_string())?;
    let info = running.info.clone();
    *cnc.advert.lock().unwrap() = Some(discovery::advertise(info.port));
    *slot = Some(running);
    Ok(info)
}

#[tauri::command]
pub async fn cnc_server_stop(cnc: State<'_, Cnc>) -> Result<(), String> {
    if let Some(running) = cnc.server.lock().await.take() {
        running.stop();
    }
    cnc.advert.lock().unwrap().take();
    Ok(())
}

#[tauri::command]
pub async fn cnc_server_info(cnc: State<'_, Cnc>) -> Result<Option<ServerInfo>, String> {
    Ok(cnc.server.lock().await.as_ref().map(|r| r.info.clone()))
}

/// Other hubs on the local network; refused (with the interface name) while a VPN is up.
#[tauri::command]
pub async fn cnc_discover() -> Result<discovery::Discovery, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let own = discovery::lan_ips(&discovery::interfaces());
        discovery::browse(std::time::Duration::from_millis(2500), &own)
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn active_states() {
        assert!(is_active(JobState::Running) && is_active(JobState::Paused));
        assert!(!is_active(JobState::Done) && !is_active(JobState::Stopped) && !is_active(JobState::Idle));
    }

    #[test]
    fn base_path() {
        assert_eq!(base_for("dev.toolbox.desktop"), "/cnc/");
        assert_eq!(base_for("dev.toolbox.cnc"), "/");
    }
}
