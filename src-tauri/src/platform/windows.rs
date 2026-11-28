//! Windows adapter. Socket and process discovery arrive in C2.

use crate::errors::AppError;

/// Platform name reported to the frontend.
pub const NAME: &str = "windows";

/// Windows is the supported target, so the adapter is always available.
pub fn ensure_supported() -> Result<(), AppError> {
    Ok(())
}
