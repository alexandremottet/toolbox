//! B-Analysis reads its dictionary from disk on desktop (b-analysis/web/src/platform.ts).

use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

const SETTINGS_FILE: &str = "b-analysis.json";

pub struct Root(Mutex<PathBuf>);

fn safe_join(root: &Path, rel: &str) -> Option<PathBuf> {
    let rel = Path::new(rel);
    if rel.components().any(|c| !matches!(c, Component::Normal(_))) {
        return None;
    }
    Some(root.join(rel))
}

fn settings_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join(SETTINGS_FILE))
}

fn default_root() -> PathBuf {
    std::env::var("DICTIONARY_PATH").map(PathBuf::from).unwrap_or_else(|_| {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../b-analysis/data/dictionary")
    })
}

fn load(app: &AppHandle) -> PathBuf {
    settings_file(app)
        .and_then(|f| std::fs::read_to_string(f).ok())
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
        .and_then(|v| v.get("dictionaryRoot")?.as_str().map(PathBuf::from))
        .unwrap_or_else(default_root)
}

fn save(app: &AppHandle, root: &Path) -> std::io::Result<()> {
    let file = settings_file(app).ok_or_else(|| std::io::Error::other("no config dir"))?;
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let json = serde_json::json!({ "dictionaryRoot": root.display().to_string() });
    std::fs::write(file, serde_json::to_string_pretty(&json)?)
}

pub fn init(app: &AppHandle) -> Root {
    Root(Mutex::new(load(app)))
}

#[tauri::command]
pub fn dictionary_root(root: State<Root>) -> String {
    root.0.lock().unwrap().display().to_string()
}

#[tauri::command]
pub fn set_dictionary_root(app: AppHandle, root: State<Root>, path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.is_dir() {
        return Err(format!("Not a folder: {path}"));
    }
    save(&app, &p).map_err(|e| e.to_string())?;
    *root.0.lock().unwrap() = p;
    Ok(())
}

#[tauri::command]
pub fn read_dictionary_file(root: State<Root>, path: String) -> Option<String> {
    let base = root.0.lock().unwrap().clone();
    std::fs::read_to_string(safe_join(&base, &path)?).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_paths_outside_root() {
        let root = Path::new("/data");
        assert!(safe_join(root, "../etc/passwd").is_none());
        assert!(safe_join(root, "/etc/passwd").is_none());
        assert_eq!(safe_join(root, "stocks/NVDA/trends.json"), Some(PathBuf::from("/data/stocks/NVDA/trends.json")));
    }
}
