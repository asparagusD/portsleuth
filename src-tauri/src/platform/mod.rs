//! Platform adapter: the only place OS-specific code lives. Each OS module exposes the same
//! items, and `current` is the one compiled for this target.

#[cfg(target_os = "linux")]
pub mod linux;
#[cfg(windows)]
pub mod windows;

#[cfg(target_os = "linux")]
pub use linux as current;
#[cfg(windows)]
pub use windows as current;

#[cfg(not(any(windows, target_os = "linux")))]
compile_error!("PortSleuth supports Windows (and later Linux) only.");
