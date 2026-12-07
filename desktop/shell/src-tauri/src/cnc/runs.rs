//! `cnc-runs.json`: how long each program took last time, as a profile along its lines, for the remaining time of the next run.

use super::store::write_atomic;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Instant;

pub const FILE: &str = "cnc-runs.json";
const MARKS: u64 = 200;
const MAX_RUNS: usize = 50;

/// `marks[k]` = active ms spent once `(k + 1) / marks.len()` of the lines were acknowledged.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RunProfile {
    pub total: u64,
    pub marks: Vec<u32>,
    /// Epoch ms of the run, to drop the oldest.
    #[serde(default)]
    pub at: u64,
}

/// FNV-1a of the streamed lines: the same program gives the same key on every run.
pub fn key(lines: &[String]) -> String {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in lines.iter().flat_map(|l| l.bytes().chain([b'\n'])) {
        h = (h ^ b as u64).wrapping_mul(0x100000001b3);
    }
    format!("{h:016x}")
}

/// Clock of one job: time counts while the machine is not held, so a tool change does not stretch the profile.
pub struct Recorder {
    pub key: String,
    total: u64,
    active_ms: u64,
    tick: Instant,
    held: bool,
    marks: Vec<u32>,
}

impl Recorder {
    pub fn new(lines: &[String], now: Instant) -> Self {
        Recorder { key: key(lines), total: lines.len() as u64, active_ms: 0, tick: now, held: false, marks: Vec::new() }
    }

    fn advance(&mut self, now: Instant) {
        if !self.held {
            self.active_ms += now.saturating_duration_since(self.tick).as_millis() as u64;
        }
        self.tick = now;
    }

    pub fn on_status(&mut self, raw: &str, now: Instant) {
        self.advance(now);
        self.held = raw.starts_with("<Hold") || raw.starts_with("<Door");
    }

    /// Returns the active time so far.
    pub fn on_ack(&mut self, acked: u64, now: Instant) -> u64 {
        self.advance(now);
        let n = MARKS.min(self.total);
        while (self.marks.len() as u64) < n && acked * n >= (self.marks.len() as u64 + 1) * self.total {
            self.marks.push(self.active_ms.min(u32::MAX as u64) as u32);
        }
        self.active_ms
    }

    pub fn profile(&self, at: u64) -> RunProfile {
        RunProfile { total: self.total, marks: self.marks.clone(), at }
    }
}

pub struct Runs {
    path: Option<PathBuf>,
    state: Mutex<HashMap<String, RunProfile>>,
}

impl Runs {
    pub fn open(dir: Option<PathBuf>) -> Self {
        let path = dir.map(|d| d.join(FILE));
        let state = path.as_ref().and_then(|p| std::fs::read_to_string(p).ok()).and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default();
        Runs { path, state: Mutex::new(state) }
    }

    pub fn get(&self, key: &str) -> Option<RunProfile> {
        self.state.lock().unwrap().get(key).cloned()
    }

    pub fn put(&self, key: String, profile: RunProfile) {
        let mut state = self.state.lock().unwrap();
        state.insert(key, profile);
        while state.len() > MAX_RUNS {
            let Some(oldest) = state.iter().min_by_key(|(_, p)| p.at).map(|(k, _)| k.clone()) else { break };
            state.remove(&oldest);
        }
        let Some(path) = &self.path else { return };
        if let Ok(text) = serde_json::to_string(&*state) {
            let _ = write_atomic(path, text.as_bytes());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    fn lines(n: usize) -> Vec<String> {
        (0..n).map(|i| format!("G1 X{i}")).collect()
    }

    #[test]
    fn same_program_same_key() {
        assert_eq!(key(&lines(3)), key(&lines(3)));
        assert_ne!(key(&lines(3)), key(&lines(4)));
        assert_ne!(key(&["G0X1".into(), "Y2".into()]), key(&["G0X1Y2".into()]));
    }

    #[test]
    fn marks_follow_the_lines_and_skip_holds() {
        let t0 = Instant::now();
        let at = |ms: u64| t0 + Duration::from_millis(ms);
        let mut r = Recorder::new(&lines(4), t0);
        assert_eq!(r.on_ack(1, at(100)), 100);
        r.on_status("<Hold:0|MPos:0,0,0>", at(150));
        r.on_status("<Hold:0|MPos:0,0,0>", at(5150));
        r.on_status("<Run|MPos:0,0,0>", at(5200));
        assert_eq!(r.on_ack(2, at(5300)), 250);
        r.on_ack(4, at(5400));
        assert_eq!(r.profile(7), RunProfile { total: 4, marks: vec![100, 250, 350, 350], at: 7 });
    }

    #[test]
    fn long_programs_keep_a_bounded_profile() {
        let t0 = Instant::now();
        let mut r = Recorder::new(&lines(1000), t0);
        for acked in 1..=1000u64 {
            r.on_ack(acked, t0 + Duration::from_millis(acked));
        }
        let p = r.profile(0);
        assert_eq!(p.marks.len(), 200);
        assert_eq!((p.marks[0], p.marks[199]), (5, 1000));
    }

    #[test]
    fn keeps_the_latest_runs_on_disk() {
        let dir = std::env::temp_dir().join(format!("toolbox-cnc-runs-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let runs = Runs::open(Some(dir.clone()));
        for i in 0..(MAX_RUNS as u64 + 5) {
            runs.put(format!("k{i}"), RunProfile { total: 1, marks: vec![i as u32], at: i });
        }
        let again = Runs::open(Some(dir.clone()));
        assert_eq!(again.get("k0"), None);
        assert_eq!(again.get("k54").map(|p| p.marks), Some(vec![54]));
        assert_eq!(again.state.lock().unwrap().len(), MAX_RUNS);
        let _ = std::fs::remove_dir_all(dir);
    }
}
