//! Prints one scan as pretty JSON, for manual checks and the G1 cross-check:
//! `cargo run --manifest-path src-tauri/Cargo.toml --example scan_json`.

use std::process::ExitCode;

use portsleuth_lib::platform::CurrentAdapter;
use portsleuth_lib::scan::scan;

fn main() -> ExitCode {
    match scan(&CurrentAdapter) {
        Ok(result) => match serde_json::to_string_pretty(&result) {
            Ok(json) => {
                println!("{json}");
                ExitCode::SUCCESS
            }
            Err(err) => {
                eprintln!("could not serialize the scan: {err}");
                ExitCode::FAILURE
            }
        },
        Err(err) => {
            eprintln!("{err}");
            ExitCode::FAILURE
        }
    }
}
