//! The one error type every Tauri command returns.

use serde::ser::{Serialize, SerializeStruct, Serializer};

/// Errors sent to the frontend as `{ "kind": "<snake_case>", "message": "<text>" }`.
/// `kind` is stable for the UI to branch on; `message` is the human-readable text.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    /// The current platform adapter does not support this yet.
    #[error("{feature} is not implemented yet")]
    NotImplemented { feature: &'static str },
}

impl AppError {
    /// Stable machine-readable name, mirrored by `AppErrorKind` in `src/lib/types.ts`.
    pub fn kind(&self) -> &'static str {
        match self {
            Self::NotImplemented { .. } => "not_implemented",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut out = serializer.serialize_struct("AppError", 2)?;
        out.serialize_field("kind", self.kind())?;
        out.serialize_field("message", &self.to_string())?;
        out.end()
    }
}

#[cfg(test)]
mod tests {
    use super::AppError;

    #[test]
    fn not_implemented_serializes_to_exact_kind_and_message() {
        let err = AppError::NotImplemented {
            feature: "Linux support",
        };
        assert_eq!(
            serde_json::to_string(&err).unwrap(),
            r#"{"kind":"not_implemented","message":"Linux support is not implemented yet"}"#
        );
    }
}
