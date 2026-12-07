//! Hub wire protocol; mirrors cnc/core/src/types.ts (ClientMsg, HubMsg, HubSnapshot…).

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::runs::RunProfile;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Realtime {
    Status,
    Hold,
    Resume,
    Reset,
    JogCancel,
    SpindleStop,
}

impl Realtime {
    pub fn byte(self) -> u8 {
        match self {
            Realtime::Status => b'?',
            Realtime::Hold => b'!',
            Realtime::Resume => b'~',
            Realtime::Reset => 0x18,
            Realtime::JogCancel => 0x85,
            Realtime::SpindleStop => 0x9e,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "t")]
pub enum ClientMsg {
    #[serde(rename = "ports")]
    Ports,
    #[serde(rename = "connect")]
    Connect { port: String, baud: u32 },
    #[serde(rename = "disconnect")]
    Disconnect,
    #[serde(rename = "send")]
    Send { lines: Vec<String> },
    #[serde(rename = "realtime")]
    Realtime { cmd: Realtime },
    #[serde(rename = "job.start")]
    JobStart {
        name: String,
        gcode: String,
        #[serde(default, rename = "startLine", skip_serializing_if = "Option::is_none")]
        start_line: Option<u64>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        preamble: Option<u64>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        sections: Vec<JobSection>,
    },
    #[serde(rename = "job.stop")]
    JobStop,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PortInfo {
    pub name: String,
    pub label: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum JobState {
    #[default]
    Idle,
    Running,
    Paused,
    Done,
    Error,
    Stopped,
}

impl JobState {
    pub fn active(self) -> bool {
        matches!(self, JobState::Running | JobState::Paused)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub struct JobInfo {
    pub state: JobState,
    pub name: String,
    pub acked: u64,
    pub total: u64,
    #[serde(default, rename = "startLine", skip_serializing_if = "Option::is_none")]
    pub start_line: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preamble: Option<u64>,
    #[serde(default, rename = "startedAt", skip_serializing_if = "Option::is_none")]
    pub started_at: Option<u64>,
    #[serde(default, rename = "endedAt", skip_serializing_if = "Option::is_none")]
    pub ended_at: Option<u64>,
    /// Run time without the holds, ms: what a run profile is measured in.
    #[serde(default, rename = "activeMs", skip_serializing_if = "Option::is_none")]
    pub active_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Dir {
    Rx,
    Tx,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HubSnapshot {
    pub connected: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub port: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_status: Option<String>,
    pub job: JobInfo,
    pub rev: u64,
    /// Hub clock (epoch ms), so a client on another computer can correct its own for the job times.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub now: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "t")]
pub enum HubMsg {
    #[serde(rename = "ports")]
    Ports { ports: Vec<PortInfo> },
    #[serde(rename = "conn")]
    Conn {
        connected: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        port: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        error: Option<String>,
    },
    #[serde(rename = "line")]
    Line { dir: Dir, text: String },
    #[serde(rename = "status")]
    Status { raw: String },
    #[serde(rename = "job")]
    Job { job: JobInfo },
    #[serde(rename = "data")]
    Data { rev: u64 },
    #[serde(rename = "snapshot")]
    Snapshot { snap: HubSnapshot },
}

impl HubMsg {
    pub fn rx(text: impl Into<String>) -> Self {
        HubMsg::Line { dir: Dir::Rx, text: text.into() }
    }
}

/// `data` is CncData or null, opaque to Rust.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Revisioned {
    pub rev: u64,
    pub data: Value,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerInfo {
    pub port: u16,
    pub token: String,
    pub urls: Vec<String>,
    pub monitor_code: String,
    pub monitor_urls: Vec<String>,
}

/// A .nc file run inside a program: `count` streamed lines from line `start`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct JobSection {
    pub name: String,
    pub start: u64,
    pub count: u64,
}

/// The G-code of the current (or last) job as streamed, for a client that did not start it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub struct JobProgram {
    pub lines: Vec<String>,
    /// The last complete run of the same program, when there was one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub profile: Option<RunProfile>,
    /// The files the program runs, when it groups several.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sections: Vec<JobSection>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn client(v: Value) -> ClientMsg {
        let m: ClientMsg = serde_json::from_value(v.clone()).unwrap();
        assert_eq!(serde_json::to_value(&m).unwrap(), v);
        m
    }

    fn hub(m: HubMsg, v: Value) {
        assert_eq!(serde_json::to_value(&m).unwrap(), v);
        assert_eq!(serde_json::from_value::<HubMsg>(v).unwrap(), m);
    }

    #[test]
    fn client_msgs_match_ts() {
        assert_eq!(client(json!({"t":"ports"})), ClientMsg::Ports);
        assert_eq!(client(json!({"t":"connect","port":"/dev/ttyUSB0","baud":115200})), ClientMsg::Connect { port: "/dev/ttyUSB0".into(), baud: 115200 });
        assert_eq!(client(json!({"t":"disconnect"})), ClientMsg::Disconnect);
        assert_eq!(client(json!({"t":"send","lines":["$X","G0 X1"]})), ClientMsg::Send { lines: vec!["$X".into(), "G0 X1".into()] });
        assert_eq!(client(json!({"t":"realtime","cmd":"jogCancel"})), ClientMsg::Realtime { cmd: Realtime::JogCancel });
        assert_eq!(client(json!({"t":"realtime","cmd":"spindleStop"})), ClientMsg::Realtime { cmd: Realtime::SpindleStop });
        for c in ["status", "hold", "resume", "reset"] {
            client(json!({"t":"realtime","cmd":c}));
        }
        assert_eq!(
            client(json!({"t":"job.start","name":"a","gcode":"G0","sections":[{"name":"a.nc","start":2,"count":5}]})),
            ClientMsg::JobStart { name: "a".into(), gcode: "G0".into(), start_line: None, preamble: None, sections: vec![JobSection { name: "a.nc".into(), start: 2, count: 5 }] }
        );
        assert_eq!(client(json!({"t":"job.start","name":"a","gcode":"G0"})), ClientMsg::JobStart { name: "a".into(), gcode: "G0".into(), start_line: None, preamble: None, sections: vec![] });
        assert_eq!(
            client(json!({"t":"job.start","name":"a","gcode":"G0","startLine":40,"preamble":9})),
            ClientMsg::JobStart { name: "a".into(), gcode: "G0".into(), start_line: Some(40), preamble: Some(9), sections: vec![] }
        );
        assert_eq!(client(json!({"t":"job.stop"})), ClientMsg::JobStop);
        assert!(serde_json::from_value::<ClientMsg>(json!({"t":"realtime","cmd":"jog_cancel"})).is_err());
    }

    #[test]
    fn hub_msgs_match_ts() {
        hub(HubMsg::Ports { ports: vec![PortInfo { name: "COM3".into(), label: "CH340".into() }] }, json!({"t":"ports","ports":[{"name":"COM3","label":"CH340"}]}));
        hub(HubMsg::Conn { connected: false, port: None, error: None }, json!({"t":"conn","connected":false}));
        hub(HubMsg::Conn { connected: true, port: Some("COM3".into()), error: Some("x".into()) }, json!({"t":"conn","connected":true,"port":"COM3","error":"x"}));
        hub(HubMsg::rx("ok"), json!({"t":"line","dir":"rx","text":"ok"}));
        hub(HubMsg::Line { dir: Dir::Tx, text: "G0".into() }, json!({"t":"line","dir":"tx","text":"G0"}));
        hub(HubMsg::Status { raw: "<Idle>".into() }, json!({"t":"status","raw":"<Idle>"}));
        let job = JobInfo { state: JobState::Error, name: "a".into(), acked: 1, total: 2, error: Some("error:2".into()), ..Default::default() };
        hub(HubMsg::Job { job: job.clone() }, json!({"t":"job","job":{"state":"error","name":"a","acked":1,"total":2,"error":"error:2"}}));
        let resumed = JobInfo { state: JobState::Running, name: "r".into(), acked: 0, total: 5, start_line: Some(40), preamble: Some(9), error: None, ..Default::default() };
        let timed = JobInfo { state: JobState::Done, name: "t".into(), acked: 2, total: 2, started_at: Some(1000), ended_at: Some(4500), active_ms: Some(3000), ..Default::default() };
        hub(HubMsg::Job { job: timed }, json!({"t":"job","job":{"state":"done","name":"t","acked":2,"total":2,"startedAt":1000,"endedAt":4500,"activeMs":3000}}));
        hub(HubMsg::Job { job: resumed }, json!({"t":"job","job":{"state":"running","name":"r","acked":0,"total":5,"startLine":40,"preamble":9}}));
        hub(HubMsg::Data { rev: 3 }, json!({"t":"data","rev":3}));
        let snap = HubSnapshot { connected: true, port: Some("COM3".into()), last_status: Some("<Idle>".into()), job: JobInfo::default(), rev: 7, now: Some(99) };
        hub(
            HubMsg::Snapshot { snap },
            json!({"t":"snapshot","snap":{"connected":true,"port":"COM3","lastStatus":"<Idle>","job":{"state":"idle","name":"","acked":0,"total":0},"rev":7,"now":99}}),
        );
    }

    #[test]
    fn revisioned_null_data() {
        let r: Revisioned = serde_json::from_value(json!({"rev":0,"data":null})).unwrap();
        assert_eq!(r.data, Value::Null);
        assert_eq!(serde_json::to_value(&r).unwrap(), json!({"rev":0,"data":null}));
    }
}
