//! Linux adapter stub. Linux support comes after the Windows MVP.

use crate::errors::AppError;

/// Platform name reported to the frontend.
pub const NAME: &str = "linux";

/// Every Linux operation fails clearly until the adapter is written.
pub fn ensure_supported() -> Result<(), AppError> {
    Err(AppError::NotImplemented {
        feature: "Linux support",
    })
}
