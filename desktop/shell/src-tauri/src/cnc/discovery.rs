//! Finds CNC hubs on the local network (mDNS), and never while a VPN is up: neither announcing nor searching.

use super::server::PORT;
use mdns_sd::{IfKind, ServiceDaemon, ServiceEvent, ServiceInfo};
use serde::Serialize;
use std::net::{IpAddr, Ipv4Addr};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::time::{Duration, Instant};

pub const SERVICE: &str = "_toolbox-cnc._tcp.local.";
const RECHECK: Duration = Duration::from_secs(5);

pub struct Iface {
    pub name: String,
    pub ip: IpAddr,
    /// Point-to-point link: tunnels and PPP.
    pub p2p: bool,
}

/// Interfaces that are administratively up. A VPN client often leaves its tunnel configured but down once disconnected: that is not a VPN in use.
pub fn interfaces() -> Vec<Iface> {
    let up = up_names();
    if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter(|i| i.is_oper_up() && up.as_ref().is_none_or(|names| names.contains(&i.name)))
        .map(|i| Iface { ip: i.ip(), p2p: i.is_p2p(), name: i.name })
        .collect()
}

/// if-addrs reads IFF_RUNNING only; a tunnel left behind keeps it without IFF_UP.
#[cfg(unix)]
fn up_names() -> Option<std::collections::HashSet<String>> {
    let mut names = std::collections::HashSet::new();
    let mut list: *mut libc::ifaddrs = std::ptr::null_mut();
    // SAFETY: getifaddrs fills `list` with a linked list that stays valid until freeifaddrs; each node and its name are read before that.
    unsafe {
        if libc::getifaddrs(&mut list) != 0 {
            return None;
        }
        let mut cur = list;
        while !cur.is_null() {
            let ifa = &*cur;
            if ifa.ifa_flags & libc::IFF_UP as libc::c_uint != 0 && !ifa.ifa_name.is_null() {
                names.insert(std::ffi::CStr::from_ptr(ifa.ifa_name).to_string_lossy().into_owned());
            }
            cur = ifa.ifa_next;
        }
        libc::freeifaddrs(list);
    }
    Some(names)
}

#[cfg(not(unix))]
fn up_names() -> Option<std::collections::HashSet<String>> {
    None
}

const TUNNEL_PREFIXES: [&str; 11] = ["utun", "tun", "tap", "wg", "ppp", "ipsec", "gpd", "zt", "tailscale", "nordlynx", "proton"];
const TUNNEL_WORDS: [&str; 6] = ["vpn", "wireguard", "openvpn", "anyconnect", "forti", "zerotier"];

fn tunnel_name(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    TUNNEL_PREFIXES.iter().any(|p| n.starts_with(p)) || TUNNEL_WORDS.iter().any(|w| n.contains(w))
}

/// 100.64.0.0/10: carrier-grade NAT range, used by mesh VPNs.
fn shared_range(ip: Ipv4Addr) -> bool {
    ip.octets()[0] == 100 && (ip.octets()[1] & 0xc0) == 64
}

fn routed_v4(ip: IpAddr) -> Option<Ipv4Addr> {
    match ip {
        IpAddr::V4(v4) if !v4.is_loopback() && !v4.is_link_local() && !v4.is_unspecified() => Some(v4),
        _ => None,
    }
}

/// Name of an interface that looks like an active VPN. macOS keeps idle `utun` interfaces with IPv6 only: those do not count.
pub fn vpn(ifaces: &[Iface]) -> Option<String> {
    ifaces.iter().find(|i| routed_v4(i.ip).is_some_and(|ip| i.p2p || tunnel_name(&i.name) || shared_range(ip))).map(|i| i.name.clone())
}

/// Private IPv4 addresses of this computer on its local networks.
pub fn lan_ips(ifaces: &[Iface]) -> Vec<Ipv4Addr> {
    ifaces.iter().filter(|i| !i.p2p && !tunnel_name(&i.name)).filter_map(|i| routed_v4(i.ip)).filter(|ip| ip.is_private()).collect()
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Found {
    pub name: String,
    /// IP address, with `:port` when it is not the usual one.
    pub host: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Default)]
pub struct Discovery {
    /// Set when the search was refused because of this VPN interface.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub vpn: Option<String>,
    pub machines: Vec<Found>,
}

fn host_of(ip: Ipv4Addr, port: u16) -> String {
    if port == PORT { ip.to_string() } else { format!("{ip}:{port}") }
}

fn instance_name() -> String {
    let host = gethostname::gethostname().to_string_lossy().into_owned();
    let name: String = host.trim_end_matches(".local").chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect();
    if name.is_empty() { "cnc".into() } else { name }
}

fn daemon() -> Option<ServiceDaemon> {
    let d = ServiceDaemon::new().ok()?;
    let _ = d.disable_interface(IfKind::IPv6);
    Some(d)
}

fn register(port: u16, ips: &[Ipv4Addr]) -> Option<ServiceDaemon> {
    let name = instance_name();
    let addrs: Vec<IpAddr> = ips.iter().map(|ip| IpAddr::V4(*ip)).collect();
    let info = ServiceInfo::new(SERVICE, &name, &format!("{name}.local."), addrs.as_slice(), port, &[("app", "toolbox-cnc")][..]).ok()?;
    let d = daemon()?;
    d.register(info).ok()?;
    Some(d)
}

/// Announces the hub while no VPN is up; dropping it stops the announce.
pub struct Advert(#[allow(dead_code)] Sender<()>);

pub fn advertise(port: u16) -> Advert {
    let (tx, stop) = mpsc::channel::<()>();
    let _ = std::thread::Builder::new().name("cnc-mdns".into()).spawn(move || {
        let mut live: Option<(ServiceDaemon, Vec<Ipv4Addr>)> = None;
        loop {
            let ifaces = interfaces();
            let want = if vpn(&ifaces).is_some() { Vec::new() } else { lan_ips(&ifaces) };
            if live.as_ref().is_some_and(|(_, ips)| *ips != want) {
                if let Some((d, _)) = live.take() {
                    let _ = d.shutdown();
                }
            }
            if live.is_none() && !want.is_empty() {
                live = register(port, &want).map(|d| (d, want));
            }
            // Disconnected = the Advert was dropped.
            if !matches!(stop.recv_timeout(RECHECK), Err(RecvTimeoutError::Timeout)) {
                break;
            }
        }
        if let Some((d, _)) = live {
            let _ = d.shutdown();
        }
    });
    Advert(tx)
}

/// Hubs answering within `wait`; `own` addresses are left out. Refused while a VPN is up.
pub fn browse(wait: Duration, own: &[Ipv4Addr]) -> Discovery {
    let ifaces = interfaces();
    if let Some(name) = vpn(&ifaces) {
        return Discovery { vpn: Some(name), machines: Vec::new() };
    }
    let mut machines: Vec<Found> = Vec::new();
    let Some(d) = daemon() else { return Discovery::default() };
    if let Ok(events) = d.browse(SERVICE) {
        let deadline = Instant::now() + wait;
        while let Ok(event) = events.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
            let ServiceEvent::ServiceResolved(svc) = event else { continue };
            let mut ips: Vec<Ipv4Addr> = svc.get_addresses_v4().into_iter().filter(|ip| ip.is_private()).collect();
            ips.sort();
            let Some(ip) = ips.first().copied() else { continue };
            if own.contains(&ip) {
                continue;
            }
            let found = Found { name: svc.get_fullname().trim_end_matches(SERVICE).trim_end_matches('.').to_string(), host: host_of(ip, svc.get_port()) };
            if !machines.contains(&found) {
                machines.push(found);
            }
        }
    }
    let _ = d.shutdown();
    Discovery { vpn: None, machines }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn iface(name: &str, ip: &str, p2p: bool) -> Iface {
        Iface { name: name.into(), ip: ip.parse().unwrap(), p2p }
    }

    #[test]
    fn a_plain_lan_is_not_a_vpn() {
        let mac = [iface("lo0", "127.0.0.1", false), iface("en0", "192.168.1.20", false), iface("en0", "fe80::1", false), iface("utun0", "fe80::2", true), iface("utun3", "fe80::3", true)];
        assert_eq!(vpn(&mac), None);
        assert_eq!(lan_ips(&mac), vec!["192.168.1.20".parse::<Ipv4Addr>().unwrap()]);
    }

    #[test]
    fn a_tunnel_with_an_ipv4_address_is_a_vpn() {
        assert_eq!(vpn(&[iface("en0", "192.168.1.20", false), iface("utun4", "10.8.0.2", true)]).as_deref(), Some("utun4"));
        assert_eq!(vpn(&[iface("wg0", "10.0.0.2", false)]).as_deref(), Some("wg0"));
        assert_eq!(vpn(&[iface("tun0", "172.16.5.1", false)]).as_deref(), Some("tun0"));
        assert_eq!(vpn(&[iface("ppp0", "10.1.1.1", false)]).as_deref(), Some("ppp0"));
        assert_eq!(vpn(&[iface("Ethernet 3", "10.9.0.4", true)]).as_deref(), Some("Ethernet 3"));
        assert_eq!(vpn(&[iface("ProtonVPN", "10.2.0.2", false)]).as_deref(), Some("ProtonVPN"));
        assert_eq!(vpn(&[iface("Cisco AnyConnect Secure Mobility Client", "10.2.0.2", false)]).is_some(), true);
    }

    #[test]
    fn a_mesh_vpn_address_is_a_vpn_whatever_the_interface_name() {
        assert_eq!(vpn(&[iface("en7", "100.101.102.103", false)]).as_deref(), Some("en7"));
        assert_eq!(vpn(&[iface("en7", "100.63.0.1", false)]), None);
        assert_eq!(vpn(&[iface("en7", "100.128.0.1", false)]), None);
    }

    #[test]
    fn only_private_lan_addresses_are_announced() {
        let ifaces = [iface("en0", "192.168.1.20", false), iface("en1", "8.8.8.8", false), iface("en2", "169.254.3.4", false), iface("utun4", "10.8.0.2", true), iface("bridge0", "10.0.0.5", false)];
        let ips: Vec<String> = lan_ips(&ifaces).iter().map(|ip| ip.to_string()).collect();
        assert_eq!(ips, vec!["192.168.1.20", "10.0.0.5"]);
    }

    #[test]
    fn host_carries_the_port_only_when_unusual() {
        let ip: Ipv4Addr = "192.168.1.20".parse().unwrap();
        assert_eq!(host_of(ip, PORT), "192.168.1.20");
        assert_eq!(host_of(ip, 9000), "192.168.1.20:9000");
    }

    /// Needs a real network, so run by hand: `cargo test finds_a_hub -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn finds_a_hub_announced_on_this_network() {
        let ifaces = interfaces();
        println!("vpn: {:?}, lan: {:?}", vpn(&ifaces), lan_ips(&ifaces));
        let _advert = advertise(9123);
        let found = browse(Duration::from_secs(4), &[]);
        println!("{found:?}");
        if found.vpn.is_none() && !lan_ips(&ifaces).is_empty() {
            assert!(found.machines.iter().any(|m| m.host.ends_with(":9123")), "{found:?}");
        } else {
            assert!(found.machines.is_empty());
        }
    }
}
