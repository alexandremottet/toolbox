//! Opens the monitor page of another machine's hub in a window of its own.

use super::auth::CODE_LEN;
use super::server::PORT;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

/// `host` is an IP address or a host name, with an optional `:port`; anything else is refused, since it ends up in a URL.
pub fn monitor_url(host: &str, code: &str) -> Option<String> {
    let (name, port) = match host.rsplit_once(':') {
        Some((n, p)) => (n, p.parse::<u16>().ok().filter(|p| *p != 0)?),
        None => (host, PORT),
    };
    let name_ok = !name.is_empty() && name.len() <= 253 && name.split('.').all(|l| !l.is_empty() && l.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'));
    let code_ok = code.len() == CODE_LEN && code.bytes().all(|b| b.is_ascii_alphanumeric());
    (name_ok && code_ok).then(|| format!("http://{name}:{port}/?monitor={code}"))
}

/// The page of a hub released before it told a followed machine from the shell would take this window for the app itself.
const NO_SHELL: &str = "try{delete window.__TAURI_INTERNALS__}catch(e){}try{Object.defineProperty(window,'__TAURI_INTERNALS__',{value:undefined,writable:false,configurable:false})}catch(e){}";

fn label(host: &str) -> String {
    format!("monitor-{}", host.replace(|c: char| !c.is_ascii_alphanumeric(), "-"))
}

#[tauri::command]
pub async fn cnc_monitor_open(app: AppHandle, host: String, code: String, title: String) -> Result<(), String> {
    let host = host.trim();
    let url = monitor_url(host, code.trim()).ok_or("invalid address or code")?;
    let label = label(host);
    if let Some(open) = app.get_webview_window(&label) {
        return open.set_focus().map_err(|e| e.to_string());
    }
    // No capability names these windows: the remote page gets no access to the app's commands.
    WebviewWindowBuilder::new(&app, label, WebviewUrl::External(url.parse().map_err(|_| "invalid address")?))
        .initialization_script(NO_SHELL)
        .title(if title.trim().is_empty() { format!("CNC · {host}") } else { format!("CNC · {}", title.trim()) })
        .inner_size(1100.0, 800.0)
        .min_inner_size(480.0, 480.0)
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_the_monitor_address() {
        assert_eq!(monitor_url("192.168.1.20", "ABCD2345").as_deref(), Some("http://192.168.1.20:8765/?monitor=ABCD2345"));
        assert_eq!(monitor_url("atelier.local:9000", "ABCD2345").as_deref(), Some("http://atelier.local:9000/?monitor=ABCD2345"));
    }

    #[test]
    fn refuses_what_is_not_a_host_or_a_code() {
        for host in ["", "a b", "evil.com/x", "user@host", "host:0", "host:port", "a..b", "http://x", "x?y=1", "x#y"] {
            assert_eq!(monitor_url(host, "ABCD2345"), None, "{host}");
        }
        for code in ["", "ABCD234", "ABCD23456", "ABCD&x=1", "ABCD 345"] {
            assert_eq!(monitor_url("192.168.1.20", code), None, "{code}");
        }
    }

    #[test]
    fn one_window_per_host() {
        assert_eq!(label("192.168.1.20:8765"), "monitor-192-168-1-20-8765");
    }
}
