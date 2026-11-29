//! Platform adapter: the only place OS-specific code lives. Each OS module implements
//! `PlatformAdapter`, and `CurrentAdapter` is the one compiled for this target, so nothing
//! above this layer knows which OS supplied the data.

use std::collections::HashMap;

use crate::errors::AppError;
use crate::models::Platform;
use crate::terminate_guard::{DenyReason, ProcessSnapshot};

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

/// What the OS let us read about one running process. `None` means it could not be read.
/// Never holds a command line, environment variables or anything from process memory.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ProcessFacts {
    pub name: Option<String>,
    pub exe_path: Option<String>,
    pub user: Option<String>,
    pub parent_pid: Option<u32>,
    /// Seconds since the Unix epoch.
    pub start_time: Option<u64>,
    /// Windows refused even a limited query handle (ERROR_ACCESS_DENIED), so the blocked
    /// fields are a permission limit, not a missing value.
    pub access_denied: bool,
}

impl ProcessFacts {
    /// Empty strings and a start time of 0 mean "not read", never a real value.
    pub fn normalized(self) -> Self {
        let text = |v: Option<String>| v.filter(|s| !s.is_empty());
        Self {
            name: text(self.name),
            exe_path: text(self.exe_path),
            user: text(self.user),
            parent_pid: self.parent_pid,
            start_time: self.start_time.filter(|&t| t != 0),
            access_denied: self.access_denied,
        }
    }
}

/// What happened when the platform was asked to terminate a process.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TerminateOutcome {
    /// `TerminateProcess` succeeded and the process exited within the wait.
    Terminated,
    /// `TerminateProcess` succeeded but the process was still running after the wait.
    StillExiting,
    /// The guard refused; nothing was terminated.
    Refused(DenyReason),
    /// Windows refused the terminate right (another user, or higher privileges).
    AccessDenied,
    /// Another OS error; nothing else was tried. Holds the Windows call, message and code,
    /// which the UI shows only under "Details".
    Failed(String),
}

/// Terminates one process, kept apart from `PlatformAdapter` so read-only fakes stay small.
pub trait ProcessTerminator {
    /// Reads the process now, asks `check`, and terminates only if it allows. One OS handle
    /// is held from the read to the terminate call, so the PID cannot change owner between.
    fn terminate(
        &self,
        pid: u32,
        check: &dyn Fn(Option<ProcessSnapshot>) -> Result<(), DenyReason>,
    ) -> Result<TerminateOutcome, AppError>;
}

/// What every OS backend provides for reading.
pub trait PlatformAdapter {
    /// Which OS this adapter reads.
    fn platform(&self) -> Platform;
    /// Every listening TCP socket, IPv4 and IPv6, distinct bindings kept.
    fn list_listeners(&self) -> Result<Vec<RawListener>, AppError>;
    /// Facts for each PID asked for. A PID missing from the map was not found (no such
    /// process, or it exited before it could be read).
    fn process_metadata(&self, pids: &[u32]) -> HashMap<u32, ProcessFacts>;
    /// The process as the terminate guard would read it now, for the details panel's tier.
    /// Read-only: it never terminates. None when the process is not running; without OS
    /// support (the default) nothing can be read, so the panel offers no Terminate.
    fn termination_snapshot(&self, pid: u32) -> Option<ProcessSnapshot> {
        let _ = pid;
        None
    }
}
