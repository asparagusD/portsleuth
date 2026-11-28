//! Platform adapter: the only place OS-specific code lives. Each OS module implements
//! `PlatformAdapter`, and `CurrentAdapter` is the one compiled for this target, so nothing
//! above this layer knows which OS supplied the data.

use crate::errors::AppError;
use crate::models::Platform;

#[cfg(target_os = "linux")]
pub mod linux;
#[cfg(windows)]
pub mod windows;

#[cfg(target_os = "linux")]
pub use linux as current;
#[cfg(target_os = "linux")]
pub use linux::LinuxAdapter as CurrentAdapter;
#[cfg(windows)]
pub use windows as current;
#[cfg(windows)]
pub use windows::WindowsAdapter as CurrentAdapter;

#[cfg(not(any(windows, target_os = "linux")))]
compile_error!("PortSleuth supports Windows (and later Linux) only.");

/// One TCP socket in LISTEN state as the OS reported it, before process metadata is added.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RawListener {
    /// Display form: `0.0.0.0`, `127.0.0.1`, `::`, `::1`, ...
    pub local_address: String,
    pub port: u16,
    pub pid: u32,
}

/// What every OS backend provides. Process metadata and termination join it later
/// (C2.3, C6).
pub trait PlatformAdapter {
    /// Which OS this adapter reads.
    fn platform(&self) -> Platform;
    /// Every listening TCP socket, IPv4 and IPv6, distinct bindings kept.
    fn list_listeners(&self) -> Result<Vec<RawListener>, AppError>;
}
