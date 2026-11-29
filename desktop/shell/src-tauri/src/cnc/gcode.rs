//! Pure G-code / GRBL text helpers.

/// Strips `;` and `(…)` comments (keeps GRBL `(MSG,…)`), whitespace, blank and `%` lines.
pub fn clean_lines(gcode: &str) -> Vec<String> {
    gcode.lines().filter_map(clean_line).collect()
}

fn clean_line(raw: &str) -> Option<String> {
    let mut out = String::with_capacity(raw.len());
    let mut rest = raw;
    while let Some(c) = rest.chars().next() {
        if c == ';' {
            break;
        }
        if c == '(' {
            let end = rest.find(')').map(|i| i + 1).unwrap_or(rest.len());
            let comment = &rest[..end];
            if comment.len() > 4 && comment[1..].to_ascii_uppercase().starts_with("MSG,") {
                out.push_str(comment);
            }
            rest = &rest[end..];
            continue;
        }
        out.push(c);
        rest = &rest[c.len_utf8()..];
    }
    let line = out.trim();
    (!line.is_empty() && line != "%").then(|| line.to_string())
}

#[derive(Debug, PartialEq, Eq)]
pub enum Rx<'a> {
    Status(&'a str),
    Ok,
    Error(&'a str),
    Alarm(&'a str),
    Other(&'a str),
}

pub fn classify(line: &str) -> Rx<'_> {
    if line.starts_with('<') && line.ends_with('>') {
        Rx::Status(line)
    } else if line == "ok" {
        Rx::Ok
    } else if line.starts_with("error:") {
        Rx::Error(line)
    } else if line.starts_with("ALARM:") {
        Rx::Alarm(line)
    } else {
        Rx::Other(line)
    }
}

/// Accumulates serial bytes and yields complete trimmed lines.
#[derive(Default)]
pub struct LineSplitter(Vec<u8>);

impl LineSplitter {
    pub fn push(&mut self, bytes: &[u8]) -> Vec<String> {
        let mut out = Vec::new();
        for &b in bytes {
            if b == b'\n' || b == b'\r' {
                if !self.0.is_empty() {
                    out.push(String::from_utf8_lossy(&self.0).trim().to_string());
                    self.0.clear();
                }
            } else if self.0.len() < 4096 {
                self.0.push(b);
            }
        }
        out.retain(|l| !l.is_empty());
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleans_comments_and_blanks() {
        let g = "%\n; header\nG21 ; mm\n\n  (setup) G90 (abs)\nG0 X1 Y2\r\n(MSG, change tool)\nM0\n(unclosed\n%\n";
        assert_eq!(clean_lines(g), vec!["G21", "G90", "G0 X1 Y2", "(MSG, change tool)", "M0"]);
    }

    #[test]
    fn classifies_grbl_lines() {
        assert_eq!(classify("<Idle|MPos:0.000,0.000,0.000|FS:0,0>"), Rx::Status("<Idle|MPos:0.000,0.000,0.000|FS:0,0>"));
        assert_eq!(classify("ok"), Rx::Ok);
        assert_eq!(classify("error:20"), Rx::Error("error:20"));
        assert_eq!(classify("ALARM:1"), Rx::Alarm("ALARM:1"));
        assert_eq!(classify("Grbl 1.1h ['$' for help]"), Rx::Other("Grbl 1.1h ['$' for help]"));
    }

    #[test]
    fn splits_lines_across_chunks() {
        let mut s = LineSplitter::default();
        assert_eq!(s.push(b"o"), Vec::<String>::new());
        assert_eq!(s.push(b"k\r\n<Idle>\r\nerr"), vec!["ok", "<Idle>"]);
        assert_eq!(s.push(b"or:9\r\n"), vec!["error:9"]);
    }
}
