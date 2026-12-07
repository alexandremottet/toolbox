//! LAN server: static cnc web app, data API and hub WebSocket for phones (token), read-only job view for monitors (code).

use super::auth::{self, Keys, Role};
use super::hub::Hub;
use super::protocol::{ClientMsg, HubMsg, JobProgram, Revisioned, ServerInfo};
use super::store::{SaveError, MAX_BYTES};
use axum::body::Body;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{DefaultBodyLimit, Extension, Request, State};
use axum::http::{header, HeaderValue, StatusCode, Uri};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::get;
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::{json, Value};
use std::net::{IpAddr, SocketAddr};
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;
use tokio::sync::{broadcast, watch};

pub const PORT: u16 = 8765;

pub enum Assets {
    /// Debug builds: files of `cnc/web/dist`.
    Dir(PathBuf),
    /// Release builds: bundled frontend, cnc app under `prefix`.
    Bundled { app: tauri::AppHandle, prefix: String },
}

struct Srv {
    hub: Arc<Hub>,
    keys: Keys,
    base: String,
    assets: Assets,
    shutdown: watch::Receiver<bool>,
}

pub struct Running {
    pub info: ServerInfo,
    stop: watch::Sender<bool>,
}

impl Running {
    pub fn stop(&self) {
        let _ = self.stop.send(true);
    }
}

/// Maps a request path to an asset path relative to the app root; None = not ours.
pub fn asset_rel(base: &str, path: &str) -> Option<String> {
    let rest = path.strip_prefix(base)?;
    let rel = Path::new(rest);
    if rel.components().any(|c| !matches!(c, Component::Normal(_))) {
        return None;
    }
    let last = rest.rsplit('/').next().unwrap_or("");
    // Extension-less paths are SPA routes.
    Some(if last.contains('.') { rest.to_string() } else { "index.html".to_string() })
}

/// `param` is `token` (pendant) or `monitor` (read-only view): the page tells the two apart by its name.
pub fn urls(port: u16, base: &str, param: &str, key: &str, ips: &[IpAddr]) -> Vec<String> {
    let hosts = ips.iter().filter(|ip| ip.is_ipv4() && !ip.is_loopback()).map(|ip| ip.to_string()).chain(["localhost".to_string()]);
    hosts.map(|h| format!("http://{h}:{port}{base}?{param}={key}")).collect()
}

pub async fn start(hub: Arc<Hub>, assets: Assets, base: String, monitor_code: String) -> std::io::Result<Running> {
    let listener = match tokio::net::TcpListener::bind(("0.0.0.0", PORT)).await {
        Ok(l) => l,
        Err(_) => tokio::net::TcpListener::bind(("0.0.0.0", 0)).await?,
    };
    let port = listener.local_addr()?.port();
    let keys = Keys { token: auth::new_token(), monitor: monitor_code };
    let ips: Vec<IpAddr> = if_addrs::get_if_addrs().unwrap_or_default().iter().map(|i| i.ip()).collect();
    let info = ServerInfo {
        port,
        token: keys.token.clone(),
        urls: urls(port, &base, "token", &keys.token, &ips),
        monitor_code: keys.monitor.clone(),
        monitor_urls: urls(port, &base, "monitor", &keys.monitor, &ips),
    };
    let (stop, shutdown) = watch::channel(false);
    let state = Arc::new(Srv { hub, keys, base, assets, shutdown: shutdown.clone() });

    let api = Router::new()
        .route("/api/data", get(get_data).put(put_data))
        .route("/api/job", get(get_job))
        .route("/api/ws", get(ws))
        .layer(middleware::from_fn_with_state(state.clone(), auth))
        .layer(DefaultBodyLimit::max(MAX_BYTES + 64 * 1024));
    let app = Router::new().merge(api).fallback(get(static_files)).with_state(state);

    let mut done = shutdown;
    tauri::async_runtime::spawn(async move {
        let serve = axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>());
        let _ = serve.with_graceful_shutdown(async move { let _ = done.wait_for(|v| *v).await; }).await;
    });
    Ok(Running { info, stop })
}

async fn auth(State(st): State<Arc<Srv>>, mut req: Request, next: Next) -> Response {
    let authz = req.headers().get(header::AUTHORIZATION).and_then(|v| v.to_str().ok());
    match auth::role_of(&st.keys, authz, req.uri().query()) {
        Some(role) => {
            req.extensions_mut().insert(role);
            next.run(req).await
        }
        None => StatusCode::UNAUTHORIZED.into_response(),
    }
}

async fn get_data(State(st): State<Arc<Srv>>, Extension(role): Extension<Role>) -> Response {
    if role != Role::Full {
        return StatusCode::FORBIDDEN.into_response();
    }
    Json::<Revisioned>(st.hub.load_data()).into_response()
}

async fn get_job(State(st): State<Arc<Srv>>) -> Json<JobProgram> {
    Json(st.hub.job_program())
}

#[derive(Deserialize)]
struct SaveBody {
    rev: u64,
    data: Value,
}

async fn put_data(State(st): State<Arc<Srv>>, Extension(role): Extension<Role>, Json(body): Json<SaveBody>) -> Response {
    if role != Role::Full {
        return StatusCode::FORBIDDEN.into_response();
    }
    let hub = st.hub.clone();
    let res = tauri::async_runtime::spawn_blocking(move || hub.save_data(body.rev, body.data)).await;
    match res {
        Ok(Ok(rev)) => Json(json!({ "rev": rev })).into_response(),
        Ok(Err(SaveError::Conflict)) => (StatusCode::CONFLICT, Json(json!({ "error": "conflict" }))).into_response(),
        Ok(Err(SaveError::TooLarge)) => StatusCode::PAYLOAD_TOO_LARGE.into_response(),
        Ok(Err(e)) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

async fn ws(State(st): State<Arc<Srv>>, Extension(role): Extension<Role>, upgrade: WebSocketUpgrade) -> Response {
    upgrade.on_upgrade(move |sock| ws_client(st, role, sock))
}

async fn send_msg(tx: &mut (impl SinkExt<Message> + Unpin), msg: &HubMsg) -> bool {
    let text = serde_json::to_string(msg).unwrap_or_default();
    tx.send(Message::Text(text.into())).await.is_ok()
}

async fn ws_client(st: Arc<Srv>, role: Role, sock: WebSocket) {
    let (mut tx, mut rx) = sock.split();
    let mut sub = st.hub.subscribe();
    let mut shutdown = st.shutdown.clone();
    if !send_msg(&mut tx, &HubMsg::Snapshot { snap: st.hub.snapshot() }).await {
        return;
    }
    loop {
        tokio::select! {
            m = sub.recv() => {
                let msg = match m {
                    Ok(m) => m,
                    Err(broadcast::error::RecvError::Lagged(_)) => HubMsg::Snapshot { snap: st.hub.snapshot() },
                    Err(broadcast::error::RecvError::Closed) => break,
                };
                if !send_msg(&mut tx, &msg).await { break; }
            }
            incoming = rx.next() => match incoming {
                Some(Ok(Message::Text(t))) => match serde_json::from_str::<ClientMsg>(&t) {
                    Ok(msg) if auth::allowed(role, &msg) => st.hub.submit(msg),
                    Ok(_) => if !send_msg(&mut tx, &HubMsg::rx("error: read-only access")).await { break; },
                    Err(e) => if !send_msg(&mut tx, &HubMsg::rx(format!("error: bad message: {e}"))).await { break; },
                },
                Some(Ok(Message::Close(_))) | Some(Err(_)) | None => break,
                Some(Ok(_)) => {}
            },
            _ = async { let _ = shutdown.wait_for(|v| *v).await; } => break,
        }
    }
    let _ = tx.close().await;
}

async fn static_files(State(st): State<Arc<Srv>>, uri: Uri) -> Response {
    let path = uri.path();
    if st.base != "/" && (path == "/" || path == st.base.trim_end_matches('/')) {
        // The query carries the access key (`?monitor=`, `?token=`).
        let query = uri.query().map(|q| format!("?{q}")).unwrap_or_default();
        return Redirect::temporary(&format!("{}{query}", st.base)).into_response();
    }
    if path.starts_with("/api/") {
        return StatusCode::NOT_FOUND.into_response();
    }
    let Some(rel) = asset_rel(&st.base, path) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let found = match &st.assets {
        Assets::Dir(dir) => std::fs::read(dir.join(&rel)).ok().map(|b| (b, mime_guess::from_path(&rel).first_or_octet_stream().to_string())),
        Assets::Bundled { app, prefix } => app.asset_resolver().get(format!("{prefix}{rel}")).map(|a| (a.bytes, a.mime_type)),
    };
    match found {
        // The bundled resolver falls back to the root index.html for unknown files.
        Some((_, mime)) if !rel.ends_with(".html") && mime.starts_with("text/html") => StatusCode::NOT_FOUND.into_response(),
        Some((bytes, mime)) => {
            let mut res = Response::new(Body::from(bytes));
            if let Ok(v) = HeaderValue::from_str(&mime) {
                res.headers_mut().insert(header::CONTENT_TYPE, v);
            }
            if rel == "index.html" {
                res.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
            }
            res
        }
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asset_paths() {
        assert_eq!(asset_rel("/cnc/", "/cnc/").as_deref(), Some("index.html"));
        assert_eq!(asset_rel("/cnc/", "/cnc/assets/app.js").as_deref(), Some("assets/app.js"));
        assert_eq!(asset_rel("/cnc/", "/cnc/projects/42").as_deref(), Some("index.html"));
        assert_eq!(asset_rel("/cnc/", "/cnc/../secret.txt"), None);
        assert_eq!(asset_rel("/cnc/", "/other/x.js"), None);
        assert_eq!(asset_rel("/", "/assets/app.js").as_deref(), Some("assets/app.js"));
        assert_eq!(asset_rel("/", "/").as_deref(), Some("index.html"));
    }

    #[test]
    fn lan_urls() {
        let ips: Vec<IpAddr> = vec!["192.168.1.20".parse().unwrap(), "127.0.0.1".parse().unwrap(), "::1".parse().unwrap()];
        assert_eq!(urls(8765, "/cnc/", "token", "tok", &ips), vec!["http://192.168.1.20:8765/cnc/?token=tok", "http://localhost:8765/cnc/?token=tok"]);
        assert_eq!(urls(8765, "/", "monitor", "ABCD2345", &ips)[0], "http://192.168.1.20:8765/?monitor=ABCD2345");
    }

    fn http(port: u16, req: &str) -> String {
        use std::io::{Read, Write};
        let mut c = std::net::TcpStream::connect(("127.0.0.1", port)).unwrap();
        c.write_all(req.as_bytes()).unwrap();
        let mut out = String::new();
        c.read_to_string(&mut out).unwrap();
        out
    }

    #[test]
    fn serves_api_and_static() {
        let dir = std::env::temp_dir().join(format!("toolbox-cnc-srv-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("index.html"), "<html>cnc</html>").unwrap();
        let hub = Hub::new(super::super::store::Store::open(None), super::super::runs::Runs::open(None), Box::new(|_| {}));
        let run = tauri::async_runtime::block_on(start(hub, Assets::Dir(dir.clone()), "/cnc/".into(), "ABCD2345".into())).unwrap();
        let (port, tok) = (run.info.port, run.info.token.clone());
        assert!(http(port, "GET /api/data HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n").starts_with("HTTP/1.1 401"));
        let ok = http(port, &format!("GET /api/data?token={tok} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n"));
        assert!(ok.starts_with("HTTP/1.1 200") && ok.ends_with(r#"{"rev":0,"data":null}"#), "{ok}");
        let body = r#"{"rev":0,"data":{"a":1}}"#;
        let put = |b: &str| http(port, &format!("PUT /api/data HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer {tok}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{b}", b.len()));
        assert!(put(body).ends_with(r#"{"rev":1}"#));
        assert!(put(body).starts_with("HTTP/1.1 409"));
        assert_eq!(run.info.monitor_urls.last().unwrap(), &format!("http://localhost:{port}/cnc/?monitor=ABCD2345"));
        let monitor = |method: &str, path: &str| http(port, &format!("{method} {path} HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ABCD2345\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()));
        assert!(monitor("GET", "/api/data").starts_with("HTTP/1.1 403"));
        assert!(monitor("PUT", "/api/data").starts_with("HTTP/1.1 403"));
        assert!(monitor("GET", "/api/job").ends_with(r#"{"lines":[]}"#));
        assert!(http(port, "GET /api/job HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n").starts_with("HTTP/1.1 401"));
        assert!(http(port, "GET / HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n").contains("location: /cnc/\r\n"));
        assert!(http(port, "GET /?monitor=ABCD2345 HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n").contains("location: /cnc/?monitor=ABCD2345\r\n"));
        assert!(http(port, "GET /cnc/projects/1 HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n").ends_with("<html>cnc</html>"));
        assert!(http(port, "GET /cnc/missing.js HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n").starts_with("HTTP/1.1 404"));
        run.stop();
        let _ = std::fs::remove_dir_all(dir);
    }
}
