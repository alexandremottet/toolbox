use std::{env, fs, path::Path};

/// Collects every `<product>/web/package.json` with a "toolbox" field (same rule as scripts/lib.mjs).
fn discover_apps(root: &Path) -> serde_json::Value {
    let mut apps = Vec::new();
    for entry in fs::read_dir(root).expect("workspace root is readable").flatten() {
        let manifest = entry.path().join("web/package.json");
        let Ok(text) = fs::read_to_string(&manifest) else { continue };
        println!("cargo:rerun-if-changed={}", manifest.display());
        let pkg: serde_json::Value = serde_json::from_str(&text).expect("package.json is valid");
        if let Some(meta) = pkg.get("toolbox") {
            let id = entry.file_name().to_string_lossy().into_owned();
            apps.push(serde_json::json!({ "id": id, "name": meta["name"], "port": meta["port"] }));
        }
    }
    apps.sort_by(|a, b| a["id"].as_str().cmp(&b["id"].as_str()));
    serde_json::Value::Array(apps)
}

fn main() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..");
    println!("cargo:rerun-if-changed={}", root.display());
    let out = Path::new(&env::var("OUT_DIR").unwrap()).join("apps.json");
    fs::write(out, discover_apps(&root).to_string()).expect("OUT_DIR is writable");
    tauri_build::build()
}
