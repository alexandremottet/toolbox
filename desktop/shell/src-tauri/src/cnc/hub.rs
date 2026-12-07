//! Owns the GRBL serial link: send-response streaming, jobs, status polling, broadcast.

use super::gcode::{self, LineSplitter, Rx};
use super::protocol::*;
use super::runs::{Recorder, RunProfile, Runs};
use super::store::{SaveError, Store};
use serde_json::Value;
use serialport::{SerialPort, SerialPortType};
use std::collections::VecDeque;
use std::io::{ErrorKind, Read, Write};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tokio::sync::broadcast;

pub type Sink = Box<dyn Fn(&HubMsg) + Send + Sync>;

const POLL: Duration = Duration::from_millis(200);
const STATUS_MIN_GAP: Duration = Duration::from_millis(100);
/// Lines written before GRBL's boot banner are lost; wait for it at most this long.
const BOOT_GRACE: Duration = Duration::from_millis(2500);
const TICK: Duration = Duration::from_millis(100);
/// Windows serialises sync I/O on a cloned COM handle and shares its timeouts: a pending read holds every write back until it times out.
#[cfg(windows)]
const READ_TIMEOUT: Duration = Duration::from_millis(20);
#[cfg(not(windows))]
const READ_TIMEOUT: Duration = Duration::from_millis(50);

enum Ack {
    Ok,
    Error(String),
}

struct Conn {
    port: String,
    writer: Mutex<Box<dyn SerialPort>>,
    alive: AtomicBool,
    /// Bumped on reset/stop/alarm so the streamer abandons the in-flight line.
    epoch: AtomicU64,
    ready: AtomicBool,
    opened: Instant,
}

impl Conn {
    fn write(&self, bytes: &[u8]) -> std::io::Result<()> {
        let mut w = self.writer.lock().unwrap();
        w.write_all(bytes)?;
        w.flush()
    }

    fn is_ready(&self) -> bool {
        self.ready.load(Ordering::SeqCst) || self.opened.elapsed() > BOOT_GRACE
    }
}

#[derive(Default)]
struct Shared {
    conn: Option<Arc<Conn>>,
    queue: VecDeque<String>,
    job: JobInfo,
    job_lines: Vec<String>,
    job_sections: Vec<JobSection>,
    job_next: usize,
    job_dirty: bool,
    rec: Option<Recorder>,
    /// Last complete run of the program now streaming.
    prev: Option<RunProfile>,
    last_status: Option<String>,
    last_status_at: Option<Instant>,
}

impl Shared {
    /// Ends an active job and drops queued lines; returns the job message to broadcast.
    fn abort(&mut self, state: JobState, error: Option<String>) -> Option<HubMsg> {
        self.queue.clear();
        if let Some(c) = &self.conn {
            c.epoch.fetch_add(1, Ordering::SeqCst);
        }
        if !self.job.state.active() {
            return None;
        }
        self.job.state = state;
        self.job.ended_at = Some(now_ms());
        self.job.error = error;
        self.job_dirty = false;
        Some(HubMsg::Job { job: self.job.clone() })
    }

    fn is_current(&self, conn: &Arc<Conn>) -> bool {
        self.conn.as_ref().is_some_and(|c| Arc::ptr_eq(c, conn))
    }
}

pub struct Hub {
    shared: Mutex<Shared>,
    wake: Condvar,
    sink: Sink,
    store: Store,
    runs: Runs,
    tx: broadcast::Sender<HubMsg>,
    cmds: Sender<ClientMsg>,
}

impl Hub {
    pub fn new(store: Store, runs: Runs, sink: Sink) -> Arc<Self> {
        let (tx, _) = broadcast::channel(512);
        let (cmds, rx) = mpsc::channel();
        let hub = Arc::new(Hub { shared: Mutex::default(), wake: Condvar::new(), sink, store, runs, tx, cmds });
        let worker = hub.clone();
        spawn("cnc-cmd", move || rx.iter().for_each(|m| worker.handle(m)));
        hub
    }

    /// Non-blocking entry point: realtime and stop act at once, the rest run in order on a worker.
    pub fn submit(self: &Arc<Self>, msg: ClientMsg) {
        match msg {
            ClientMsg::Realtime { .. } | ClientMsg::JobStop => self.handle(msg),
            _ => {
                let _ = self.cmds.send(msg);
            }
        }
    }

    fn lock(&self) -> MutexGuard<'_, Shared> {
        self.shared.lock().unwrap()
    }

    pub fn subscribe(&self) -> broadcast::Receiver<HubMsg> {
        self.tx.subscribe()
    }

    pub fn emit(&self, msg: HubMsg) {
        (self.sink)(&msg);
        let _ = self.tx.send(msg);
    }

    fn emit_opt(&self, msg: Option<HubMsg>) {
        if let Some(m) = msg {
            self.emit(m);
        }
    }

    pub fn snapshot(&self) -> HubSnapshot {
        let s = self.lock();
        HubSnapshot {
            connected: s.conn.is_some(),
            port: s.conn.as_ref().map(|c| c.port.clone()),
            last_status: s.last_status.clone(),
            job: s.job.clone(),
            rev: self.store.rev(),
            now: Some(now_ms()),
        }
    }

    /// Lines stay after the job ends, so a monitor that joins late still sees what ran.
    pub fn job_program(&self) -> JobProgram {
        let s = self.lock();
        JobProgram { lines: s.job_lines.clone(), profile: s.prev.clone(), sections: s.job_sections.clone() }
    }

    pub fn load_data(&self) -> Revisioned {
        self.store.load()
    }

    pub fn save_data(&self, rev: u64, data: Value) -> Result<u64, SaveError> {
        let rev = self.store.save(rev, data)?;
        self.emit(HubMsg::Data { rev });
        Ok(rev)
    }

    fn handle(self: &Arc<Self>, msg: ClientMsg) {
        match msg {
            ClientMsg::Ports => self.emit(HubMsg::Ports { ports: list_ports() }),
            ClientMsg::Connect { port, baud } => self.connect(port, baud),
            ClientMsg::Disconnect => self.disconnect(None, None),
            ClientMsg::Send { lines } => self.send(lines),
            ClientMsg::Realtime { cmd } => self.realtime(cmd),
            ClientMsg::JobStart { name, gcode, start_line, preamble, sections } => self.start_job(name, &gcode, start_line, preamble, sections),
            ClientMsg::JobStop => self.stop_job(),
        }
    }

    fn send(&self, lines: Vec<String>) {
        let err = {
            let mut s = self.lock();
            if s.conn.is_none() {
                Some("error: not connected")
            } else if s.job.state.active() {
                Some("error: job running")
            } else {
                s.queue.extend(lines.iter().map(|l| l.trim().to_string()).filter(|l| !l.is_empty()));
                None
            }
        };
        match err {
            Some(e) => self.emit(HubMsg::rx(e)),
            None => self.wake.notify_all(),
        }
    }

    fn realtime(&self, cmd: Realtime) {
        let mut s = self.lock();
        let Some(conn) = s.conn.clone() else {
            drop(s);
            return self.emit(HubMsg::rx("error: not connected"));
        };
        if let Err(e) = conn.write(&[cmd.byte()]) {
            drop(s);
            return self.disconnect(Some(&conn), Some(format!("serial write failed: {e}")));
        }
        let msg = match cmd {
            Realtime::Hold if s.job.state == JobState::Running => {
                s.job.state = JobState::Paused;
                Some(HubMsg::Job { job: s.job.clone() })
            }
            Realtime::Resume if s.job.state == JobState::Paused => {
                s.job.state = JobState::Running;
                Some(HubMsg::Job { job: s.job.clone() })
            }
            Realtime::Reset => s.abort(JobState::Stopped, None),
            _ => None,
        };
        drop(s);
        self.wake.notify_all();
        self.emit_opt(msg);
    }

    fn start_job(&self, name: String, gcode: &str, start_line: Option<u64>, preamble: Option<u64>, sections: Vec<JobSection>) {
        let lines = gcode::clean_lines(gcode);
        let msg = {
            let mut s = self.lock();
            if s.conn.is_none() {
                Err("error: not connected")
            } else if s.job.state.active() {
                Err("error: job running")
            } else {
                let total = lines.len() as u64;
                let state = if total == 0 { JobState::Done } else { JobState::Running };
                let started_at = now_ms();
                let ended_at = (total == 0).then_some(started_at);
                s.job = JobInfo { state, name, acked: 0, total, start_line, preamble, started_at: Some(started_at), ended_at, active_ms: Some(0), error: None };
                let rec = Recorder::new(&lines, Instant::now());
                s.prev = self.runs.get(&rec.key);
                s.rec = Some(rec);
                s.job_lines = lines;
                s.job_sections = sections;
                s.job_next = 0;
                s.job_dirty = false;
                Ok(HubMsg::Job { job: s.job.clone() })
            }
        };
        match msg {
            Ok(m) => {
                self.wake.notify_all();
                self.emit(m);
            }
            Err(e) => self.emit(HubMsg::rx(e)),
        }
    }

    fn stop_job(&self) {
        let mut s = self.lock();
        let lost = s.conn.clone().and_then(|c| c.write(&[Realtime::Reset.byte()]).err().map(|e| (c, e)));
        let msg = s.abort(JobState::Stopped, None);
        drop(s);
        self.wake.notify_all();
        self.emit_opt(msg);
        if let Some((c, e)) = lost {
            self.disconnect(Some(&c), Some(format!("serial write failed: {e}")));
        }
    }

    fn connect(self: &Arc<Self>, port: String, baud: u32) {
        self.disconnect(None, None);
        match serialport::new(&port, baud).timeout(READ_TIMEOUT).open() {
            Ok(p) => self.attach(port, p),
            Err(e) => self.emit(HubMsg::Conn { connected: false, port: Some(port), error: Some(e.to_string()) }),
        }
    }

    fn attach(self: &Arc<Self>, port: String, opened: Box<dyn SerialPort>) {
        #[cfg_attr(windows, allow(unused_mut))]
        let (reader, mut writer) = match opened.try_clone() {
            Ok(r) => (r, opened),
            Err(e) => {
                return self.emit(HubMsg::Conn { connected: false, port: Some(port), error: Some(e.to_string()) });
            }
        };
        #[cfg(not(windows))]
        let _ = writer.set_timeout(Duration::from_secs(1));
        let conn = Arc::new(Conn {
            port: port.clone(),
            writer: Mutex::new(writer),
            alive: AtomicBool::new(true),
            epoch: AtomicU64::new(0),
            ready: AtomicBool::new(false),
            opened: Instant::now(),
        });
        {
            let mut s = self.lock();
            s.conn = Some(conn.clone());
            s.queue.clear();
            s.last_status = None;
        }
        self.emit(HubMsg::Conn { connected: true, port: Some(port), error: None });
        let (ack_tx, ack_rx) = mpsc::channel();
        spawn("cnc-reader", { let (h, c) = (self.clone(), conn.clone()); move || h.read_loop(c, reader, ack_tx) });
        spawn("cnc-stream", { let (h, c) = (self.clone(), conn.clone()); move || h.stream_loop(c, ack_rx) });
        spawn("cnc-poll", { let h = self.clone(); move || h.poll_loop(conn) });
    }

    /// Drops the link (only `only` if given); a running job ends in error.
    fn disconnect(&self, only: Option<&Arc<Conn>>, error: Option<String>) {
        let (conn, job) = {
            let mut s = self.lock();
            if only.is_some_and(|c| !s.is_current(c)) {
                return;
            }
            let job = s.abort(JobState::Error, Some(error.clone().unwrap_or_else(|| "disconnected".into())));
            let Some(conn) = s.conn.take() else { return };
            s.last_status = None;
            (conn, job)
        };
        conn.alive.store(false, Ordering::SeqCst);
        self.wake.notify_all();
        self.emit(HubMsg::Conn { connected: false, port: Some(conn.port.clone()), error });
        self.emit_opt(job);
    }

    fn read_loop(&self, conn: Arc<Conn>, mut port: Box<dyn SerialPort>, acks: Sender<Ack>) {
        let mut buf = [0u8; 1024];
        let mut split = LineSplitter::default();
        while conn.alive.load(Ordering::SeqCst) {
            match port.read(&mut buf) {
                Ok(n) => {
                    for line in split.push(&buf[..n]) {
                        self.on_rx(&conn, &line, &acks);
                    }
                }
                Err(e) if matches!(e.kind(), ErrorKind::TimedOut | ErrorKind::Interrupted | ErrorKind::WouldBlock) => {}
                Err(e) => return self.disconnect(Some(&conn), Some(format!("serial lost: {e}"))),
            }
        }
    }

    fn on_rx(&self, conn: &Arc<Conn>, line: &str, acks: &Sender<Ack>) {
        match gcode::classify(line) {
            Rx::Status(raw) => {
                let mut s = self.lock();
                if !s.is_current(conn) {
                    return;
                }
                s.last_status = Some(raw.to_string());
                let now = Instant::now();
                if s.job.state.active() {
                    if let Some(rec) = s.rec.as_mut() {
                        rec.on_status(raw, now);
                    }
                }
                // GRBL sends the new WCO in one report only (then every 10-30): dropping it freezes WPos.
                if !raw.contains("|WCO:") && s.last_status_at.is_some_and(|t| now - t < STATUS_MIN_GAP) {
                    return;
                }
                s.last_status_at = Some(now);
                drop(s);
                self.emit(HubMsg::Status { raw: raw.to_string() });
            }
            Rx::Ok => {
                let _ = acks.send(Ack::Ok);
                if !self.lock().job.state.active() {
                    self.emit(HubMsg::rx(line));
                }
            }
            Rx::Error(e) => {
                let _ = acks.send(Ack::Error(e.to_string()));
                self.emit(HubMsg::rx(line));
            }
            Rx::Alarm(a) => {
                self.emit(HubMsg::rx(line));
                let msg = self.lock().abort(JobState::Error, Some(a.to_string()));
                self.emit_opt(msg);
            }
            Rx::Other(text) => {
                self.emit(HubMsg::rx(line));
                if text.starts_with("Grbl ") {
                    let was_ready = conn.ready.swap(true, Ordering::SeqCst);
                    if was_ready || conn.opened.elapsed() > BOOT_GRACE {
                        let msg = self.lock().abort(JobState::Error, Some("GRBL reset".into()));
                        self.emit_opt(msg);
                    }
                    self.wake.notify_all();
                }
            }
        }
    }

    fn stream_loop(&self, conn: Arc<Conn>, acks: Receiver<Ack>) {
        loop {
            // Picked and written under the lock so a concurrent stop/reset can't let a stale line through.
            let (line, is_job, epoch, written) = {
                let mut s = self.lock();
                let (line, is_job) = loop {
                    if !conn.alive.load(Ordering::SeqCst) {
                        return;
                    }
                    if conn.is_ready() {
                        if s.job.state == JobState::Running && s.job_next < s.job_lines.len() {
                            s.job_next += 1;
                            break (s.job_lines[s.job_next - 1].clone(), true);
                        }
                        if !s.job.state.active() {
                            if let Some(l) = s.queue.pop_front() {
                                break (l, false);
                            }
                        }
                    }
                    s = self.wake.wait_timeout(s, TICK).unwrap().0;
                };
                while acks.try_recv().is_ok() {}
                let written = conn.write(format!("{line}\n").as_bytes());
                (line, is_job, conn.epoch.load(Ordering::SeqCst), written)
            };
            if let Err(e) = written {
                return self.disconnect(Some(&conn), Some(format!("serial write failed: {e}")));
            }
            if !is_job {
                self.emit(HubMsg::Line { dir: Dir::Tx, text: line.clone() });
            }
            let ack = loop {
                match acks.recv_timeout(TICK) {
                    Ok(a) => break Some(a),
                    Err(RecvTimeoutError::Timeout) if conn.epoch.load(Ordering::SeqCst) != epoch => break None,
                    Err(RecvTimeoutError::Timeout) if conn.alive.load(Ordering::SeqCst) => {}
                    Err(_) => return,
                }
            };
            if let (true, Some(ack)) = (is_job, ack) {
                self.job_ack(&conn, epoch, ack, &line);
            }
        }
    }

    fn job_ack(&self, conn: &Conn, epoch: u64, ack: Ack, line: &str) {
        let mut s = self.lock();
        if conn.epoch.load(Ordering::SeqCst) != epoch || !s.job.state.active() {
            return;
        }
        let mut finished = None;
        let msg = match ack {
            Ack::Ok => {
                s.job.acked += 1;
                let acked = s.job.acked;
                if let Some(active) = s.rec.as_mut().map(|r| r.on_ack(acked, Instant::now())) {
                    s.job.active_ms = Some(active);
                }
                if s.job.acked >= s.job.total {
                    s.job.state = JobState::Done;
                    let ended = now_ms();
                    s.job.ended_at = Some(ended);
                    s.job_dirty = false;
                    finished = s.rec.take().map(|r| (r.key.clone(), r.profile(ended)));
                    Some(HubMsg::Job { job: s.job.clone() })
                } else {
                    s.job_dirty = true;
                    None
                }
            }
            Ack::Error(e) => {
                let n = s.job.acked + 1;
                s.abort(JobState::Error, Some(format!("{e} at line {n}: {line}")))
            }
        };
        drop(s);
        if let Some((key, profile)) = finished {
            self.runs.put(key, profile);
        }
        self.emit_opt(msg);
    }

    /// Polls `?` and flushes throttled job progress.
    fn poll_loop(&self, conn: Arc<Conn>) {
        while conn.alive.load(Ordering::SeqCst) {
            std::thread::sleep(POLL);
            if !conn.alive.load(Ordering::SeqCst) {
                return;
            }
            if let Err(e) = conn.write(b"?") {
                return self.disconnect(Some(&conn), Some(format!("serial write failed: {e}")));
            }
            let msg = {
                let mut s = self.lock();
                std::mem::take(&mut s.job_dirty).then(|| HubMsg::Job { job: s.job.clone() })
            };
            self.emit_opt(msg);
        }
    }
}

/// Wall-clock epoch milliseconds, the clock of `JobInfo.startedAt` / `endedAt`.
fn now_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

fn spawn(name: &str, f: impl FnOnce() + Send + 'static) {
    std::thread::Builder::new().name(name.into()).spawn(f).expect("spawn cnc thread");
}

pub fn list_ports() -> Vec<PortInfo> {
    serialport::available_ports()
        .unwrap_or_default()
        .into_iter()
        .map(|p| {
            let label = match &p.port_type {
                SerialPortType::UsbPort(u) => u.product.clone().or_else(|| u.manufacturer.clone()).unwrap_or_else(|| format!("USB {:04x}:{:04x}", u.vid, u.pid)),
                SerialPortType::BluetoothPort => "Bluetooth".into(),
                SerialPortType::PciPort => "PCI".into(),
                SerialPortType::Unknown => p.port_name.clone(),
            };
            PortInfo { name: p.port_name, label }
        })
        .collect()
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use serialport::TTYPort;

    /// Fake GRBL on a pty: banner, `ok` per line, `error:20` for `BAD`, status on `?`.
    fn fake_grbl(mut master: TTYPort) {
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(100));
            let _ = master.write_all(b"\r\nGrbl 1.1h ['$' for help]\r\n");
            let mut line = Vec::new();
            let mut buf = [0u8; 256];
            loop {
                let n = match master.read(&mut buf) {
                    Ok(n) => n,
                    Err(e) if e.kind() == ErrorKind::TimedOut => continue,
                    Err(_) => return,
                };
                for &b in &buf[..n] {
                    let reply: &[u8] = match b {
                        b'?' => b"<Idle|MPos:0.000,0.000,0.000|FS:0,0>\r\n",
                        b'\n' => {
                            // A real controller takes time per line; without it a long job ends before the test can pause it.
                            std::thread::sleep(Duration::from_millis(1));
                            let l = std::mem::take(&mut line);
                            if l == b"BAD" { b"error:20\r\n" } else { b"ok\r\n" }
                        }
                        b'!' | b'~' | 0x18 | 0x85 | 0x9e => b"",
                        _ => {
                            line.push(b);
                            b""
                        }
                    };
                    let _ = master.write_all(reply);
                }
            }
        });
    }

    fn setup() -> (Arc<Hub>, Arc<Mutex<Vec<HubMsg>>>) {
        let (mut master, slave) = TTYPort::pair().expect("pty");
        master.set_timeout(Duration::from_millis(50)).unwrap();
        let mut slave = slave;
        slave.set_timeout(Duration::from_millis(50)).unwrap();
        fake_grbl(master);
        let log = Arc::new(Mutex::new(Vec::new()));
        let sink_log = log.clone();
        let hub = Hub::new(Store::open(None), Runs::open(None), Box::new(move |m| sink_log.lock().unwrap().push(m.clone())));
        hub.disconnect(None, None);
        hub.attach("pty".into(), Box::new(slave));
        (hub, log)
    }

    fn wait_job(hub: &Hub, done: impl Fn(&JobInfo) -> bool) -> JobInfo {
        for _ in 0..100 {
            let job = hub.snapshot().job;
            if done(&job) {
                return job;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        panic!("timeout: {:?}", hub.snapshot().job);
    }

    #[test]
    fn streams_job_and_reports_errors() {
        let (hub, log) = setup();
        hub.submit(ClientMsg::JobStart { name: "a".into(), gcode: "G21 ; mm\n\nG0 X1\nG0 X2\n".into(), start_line: Some(7), preamble: Some(1), sections: vec![] });
        let job = wait_job(&hub, |j| !j.state.active() && j.total > 0);
        assert_eq!((job.state, job.acked, job.total, job.start_line, job.preamble), (JobState::Done, 3, 3, Some(7), Some(1)));
        assert!(job.started_at.is_some_and(|s| job.ended_at.is_some_and(|e| e >= s)));
        assert!(hub.snapshot().connected);
        let first = hub.job_program();
        assert!(first.sections.is_empty());
        assert_eq!(first.lines, vec!["G21", "G0 X1", "G0 X2"]);
        assert_eq!(first.profile, None);
        assert!(job.active_ms.is_some());

        hub.submit(ClientMsg::JobStart { name: "again".into(), gcode: "G21\nG0 X1\nG0 X2".into(), start_line: None, preamble: None, sections: vec![] });
        wait_job(&hub, |j| j.name == "again" && !j.state.active());
        let profile = hub.job_program().profile.expect("profile of the first run");
        assert_eq!((profile.total, profile.marks.len()), (3, 3));

        hub.submit(ClientMsg::JobStart { name: "b".into(), gcode: "G0\nBAD\nG1".into(), start_line: None, preamble: None, sections: vec![] });
        let job = wait_job(&hub, |j| j.name == "b" && !j.state.active());
        assert_eq!((job.state, job.acked), (JobState::Error, 1));
        assert!(job.error.unwrap().starts_with("error:20 at line 2"));

        hub.submit(ClientMsg::Send { lines: vec!["$X".into()] });
        std::thread::sleep(Duration::from_millis(300));
        assert!(hub.snapshot().last_status.is_some_and(|s| s.starts_with("<Idle")));
        let log = log.lock().unwrap();
        assert!(log.contains(&HubMsg::Line { dir: Dir::Tx, text: "$X".into() }));
        assert!(log.contains(&HubMsg::rx("ok")));
        assert!(!log.contains(&HubMsg::Line { dir: Dir::Tx, text: "G0 X1".into() }));
    }

    #[test]
    fn hold_resume_stop() {
        let (hub, _log) = setup();
        std::thread::sleep(Duration::from_millis(300));
        let gcode = (0..2000).map(|i| format!("G1 X{i}")).collect::<Vec<_>>().join("\n");
        hub.submit(ClientMsg::JobStart { name: "long".into(), gcode, start_line: None, preamble: None, sections: vec![] });
        wait_job(&hub, |j| j.state == JobState::Running);
        hub.submit(ClientMsg::Realtime { cmd: Realtime::Hold });
        assert_eq!(hub.snapshot().job.state, JobState::Paused);
        hub.submit(ClientMsg::Send { lines: vec!["G0".into()] });
        hub.submit(ClientMsg::Realtime { cmd: Realtime::Resume });
        assert_eq!(hub.snapshot().job.state, JobState::Running);
        hub.submit(ClientMsg::JobStop);
        let job = hub.snapshot().job;
        assert_eq!(job.state, JobState::Stopped);
        assert!(job.started_at.is_some() && job.ended_at.is_some());
        assert!(job.acked < job.total);
    }
}
