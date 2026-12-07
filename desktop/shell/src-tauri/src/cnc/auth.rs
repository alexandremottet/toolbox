//! Who a LAN client is: the pendant token gives full control, the monitor code read-only access plus the stop.

use super::protocol::ClientMsg;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    Full,
    Monitor,
}

pub struct Keys {
    pub token: String,
    pub monitor: String,
}

/// No 0/O/1/I: the code is read on one screen and typed on another.
const CODE_ALPHABET: &[u8; 32] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
pub const CODE_LEN: usize = 8;

pub fn new_token() -> String {
    let mut b = [0u8; 16];
    getrandom::fill(&mut b).expect("os rng");
    b.iter().map(|x| format!("{x:02x}")).collect()
}

pub fn new_code() -> String {
    let mut b = [0u8; CODE_LEN];
    getrandom::fill(&mut b).expect("os rng");
    b.iter().map(|x| CODE_ALPHABET[(x & 31) as usize] as char).collect()
}

fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// Accepts `Authorization: Bearer <key>` or `?token=<key>`.
pub fn role_of(keys: &Keys, authorization: Option<&str>, query: Option<&str>) -> Option<Role> {
    let from_header = authorization.and_then(|h| h.strip_prefix("Bearer ")).map(str::trim);
    let from_query = query.and_then(|q| q.split('&').find_map(|kv| kv.strip_prefix("token=")));
    let is = |key: &str| !key.is_empty() && [from_header, from_query].into_iter().flatten().any(|t| ct_eq(t.as_bytes(), key.as_bytes()));
    if is(&keys.token) {
        Some(Role::Full)
    } else if is(&keys.monitor) {
        Some(Role::Monitor)
    } else {
        None
    }
}

/// A monitor may only stop the machine.
pub fn allowed(role: Role, msg: &ClientMsg) -> bool {
    role == Role::Full || matches!(msg, ClientMsg::JobStop)
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::protocol::Realtime;

    fn keys() -> Keys {
        Keys { token: "0123456789abcdef0123456789abcdef".into(), monitor: "ABCD2345".into() }
    }

    #[test]
    fn token_gives_full_control() {
        let k = keys();
        let t = k.token.clone();
        assert_eq!(role_of(&k, Some(&format!("Bearer {t}")), None), Some(Role::Full));
        assert_eq!(role_of(&k, None, Some(&format!("a=1&token={t}"))), Some(Role::Full));
        assert_eq!(role_of(&k, Some("Bearer nope"), Some("token=nope")), None);
        assert_eq!(role_of(&k, Some(&t), None), None);
        assert_eq!(role_of(&k, None, None), None);
        assert_eq!(role_of(&k, None, Some(&format!("token={t}x"))), None);
    }

    #[test]
    fn code_gives_monitor_only() {
        let k = keys();
        assert_eq!(role_of(&k, Some("Bearer ABCD2345"), None), Some(Role::Monitor));
        assert_eq!(role_of(&k, None, Some("token=ABCD2345")), Some(Role::Monitor));
        assert_eq!(role_of(&k, None, Some("token=abcd2345")), None);
    }

    #[test]
    fn empty_key_never_matches() {
        let k = Keys { token: "t".into(), monitor: String::new() };
        assert_eq!(role_of(&k, None, Some("token=")), None);
        assert_eq!(role_of(&k, Some("Bearer "), None), None);
    }

    #[test]
    fn monitor_can_only_stop() {
        assert!(allowed(Role::Monitor, &ClientMsg::JobStop));
        let refused = [
            ClientMsg::Ports,
            ClientMsg::Connect { port: "p".into(), baud: 115200 },
            ClientMsg::Disconnect,
            ClientMsg::Send { lines: vec!["G0 X1".into()] },
            ClientMsg::Realtime { cmd: Realtime::Resume },
            ClientMsg::Realtime { cmd: Realtime::Reset },
            ClientMsg::JobStart { name: "a".into(), gcode: "G0".into(), start_line: None, preamble: None, sections: vec![] },
        ];
        for m in &refused {
            assert!(!allowed(Role::Monitor, m), "{m:?}");
            assert!(allowed(Role::Full, m));
        }
    }

    #[test]
    fn generated_keys() {
        assert_eq!(new_token().len(), 32);
        assert_ne!(new_token(), new_token());
        let code = new_code();
        assert_eq!(code.len(), CODE_LEN);
        assert!(code.bytes().all(|b| CODE_ALPHABET.contains(&b)));
    }
}
