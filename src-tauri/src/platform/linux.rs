//! Linux adapter stub. Linux support comes after the Windows MVP.

use std::collections::HashMap;

use super::{PlatformAdapter, ProcessFacts, RawListener};
use crate::errors::AppError;
use crate::models::Platform;

/// Platform name reported to the frontend.
pub const NAME: &str = "linux";

/// Every Linux operation fails clearly until the adapter is written.
pub fn ensure_supported() -> Result<(), AppError> {
    Err(AppError::NotImplemented {
        feature: "Linux support",
    })
}

/// Linux backend (not implemented yet).
pub struct LinuxAdapter;

impl PlatformAdapter for LinuxAdapter {
    fn platform(&self) -> Platform {
        Platform::Linux
    }

    fn list_listeners(&self) -> Result<Vec<RawListener>, AppError> {
        ensure_supported().map(|()| Vec::new())
    }

    fn process_metadata(&self, _pids: &[u32]) -> HashMap<u32, ProcessFacts> {
        HashMap::new()
    }
}
