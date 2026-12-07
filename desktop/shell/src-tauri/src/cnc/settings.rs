//! `cnc-hub.json`: what the LAN server keeps between launches.

use super::auth;
use super::store::write_atomic;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;

pub const FILE: &str = "cnc-hub.json";

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct HubSettings {
    /// Kept so a monitor that saved this machine reconnects after a restart.
    pub monitor_code: String,
    /// Start the LAN server with the app.
    pub autostart: bool,
}

pub struct Settings {
    path: Option<PathBuf>,
    state: Mutex<HubSettings>,
}

impl Settings {
    pub fn open(dir: Option<PathBuf>) -> Self {
        let path = dir.map(|d| d.join(FILE));
        let mut state: HubSettings = path.as_ref().and_then(|p| std::fs::read_to_string(p).ok()).and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default();
        let fresh = state.monitor_code.len() != auth::CODE_LEN;
        if fresh {
            state.monitor_code = auth::new_code();
        }
        let settings = Settings { path, state: Mutex::new(state) };
        if fresh {
            settings.write();
        }
        settings
    }

    pub fn get(&self) -> HubSettings {
        self.state.lock().unwrap().clone()
    }

    pub fn set_autostart(&self, on: bool) {
        self.state.lock().unwrap().autostart = on;
        self.write();
    }

    fn write(&self) {
        let Some(path) = &self.path else { return };
        if let Ok(text) = serde_json::to_string(&self.get()) {
            let _ = write_atomic(path, text.as_bytes());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn code_and_autostart_survive_a_restart() {
        let dir = std::env::temp_dir().join(format!("toolbox-cnc-settings-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let first = Settings::open(Some(dir.clone()));
        let code = first.get().monitor_code;
        assert_eq!(code.len(), auth::CODE_LEN);
        assert!(!first.get().autostart);
        first.set_autostart(true);
        let again = Settings::open(Some(dir.clone())).get();
        assert_eq!(again, HubSettings { monitor_code: code, autostart: true });
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn works_without_a_folder() {
        let s = Settings::open(None);
        s.set_autostart(true);
        assert!(s.get().autostart);
    }
}
