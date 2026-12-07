//! `cnc.json` = {rev, data}, revision-checked, written atomically.

use super::protocol::Revisioned;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const FILE: &str = "cnc.json";
pub const MAX_BYTES: usize = 5 * 1024 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub enum SaveError {
    Conflict,
    TooLarge,
    Io(String),
}

impl std::fmt::Display for SaveError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SaveError::Conflict => f.write_str("conflict"),
            SaveError::TooLarge => f.write_str("too large"),
            SaveError::Io(e) => f.write_str(e),
        }
    }
}

/// Portable mode: a `data` folder next to the executable wins over the app data dir.
pub fn data_dir(exe: Option<&Path>, app_data: Option<PathBuf>) -> Option<PathBuf> {
    exe.and_then(Path::parent).map(|d| d.join("data")).filter(|d| d.is_dir()).or(app_data)
}

pub struct Store {
    path: Option<PathBuf>,
    state: Mutex<Revisioned>,
}

impl Store {
    pub fn open(dir: Option<PathBuf>) -> Self {
        let path = dir.map(|d| d.join(FILE));
        let state = path
            .as_ref()
            .and_then(|p| std::fs::read_to_string(p).ok())
            .and_then(|s| serde_json::from_str::<Revisioned>(&s).ok())
            .unwrap_or(Revisioned { rev: 0, data: Value::Null });
        Store { path, state: Mutex::new(state) }
    }

    pub fn load(&self) -> Revisioned {
        self.state.lock().unwrap().clone()
    }

    pub fn rev(&self) -> u64 {
        self.state.lock().unwrap().rev
    }

    /// Returns the new rev; `rev` must be the one the client last loaded.
    pub fn save(&self, rev: u64, data: Value) -> Result<u64, SaveError> {
        let mut state = self.state.lock().unwrap();
        if rev != state.rev {
            return Err(SaveError::Conflict);
        }
        let next = Revisioned { rev: state.rev + 1, data };
        let text = serde_json::to_string(&next).map_err(|e| SaveError::Io(e.to_string()))?;
        if text.len() > MAX_BYTES {
            return Err(SaveError::TooLarge);
        }
        if let Some(path) = &self.path {
            write_atomic(path, text.as_bytes()).map_err(|e| SaveError::Io(e.to_string()))?;
        }
        *state = next;
        Ok(state.rev)
    }
}

pub(super) fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension("json.tmp");
    {
        use std::io::Write;
        let mut f = std::fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    std::fs::rename(&tmp, path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn tmp_dir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("toolbox-cnc-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn conflict_and_persistence() {
        let dir = tmp_dir("store");
        let s = Store::open(Some(dir.clone()));
        assert_eq!(s.load(), Revisioned { rev: 0, data: Value::Null });
        assert_eq!(s.save(0, json!({"a":1})), Ok(1));
        assert_eq!(s.save(0, json!({"a":2})), Err(SaveError::Conflict));
        assert_eq!(SaveError::Conflict.to_string(), "conflict");
        assert_eq!(s.save(1, json!({"a":3})), Ok(2));
        let again = Store::open(Some(dir.clone()));
        assert_eq!(again.load(), Revisioned { rev: 2, data: json!({"a":3}) });
        assert!(!dir.join("cnc.json.tmp").exists());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn rejects_oversized() {
        let s = Store::open(None);
        let big = "x".repeat(MAX_BYTES + 1);
        assert_eq!(s.save(0, json!(big)), Err(SaveError::TooLarge));
        assert_eq!(s.rev(), 0);
    }

    #[test]
    fn portable_dir_wins() {
        let dir = tmp_dir("portable");
        std::fs::create_dir_all(dir.join("data")).unwrap();
        let exe = dir.join("toolbox.exe");
        let app = PathBuf::from("/appdata");
        assert_eq!(data_dir(Some(&exe), Some(app.clone())), Some(dir.join("data")));
        assert_eq!(data_dir(Some(&dir.join("sub/x.exe")), Some(app.clone())), Some(app));
        let _ = std::fs::remove_dir_all(dir);
    }
}
