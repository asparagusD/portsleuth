mod commands;
pub mod details;
pub mod errors;
pub mod models;
pub mod platform;
pub mod scan;

// Public so the terminate command (C6.2) and its integration tests share one guard.
pub use commands::terminate_guard;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Dev builds only: debug logs (scan timing) to stderr when RUST_LOG asks for them, e.g.
    // RUST_LOG=portsleuth_lib=debug. Release builds install no logger, so nothing is logged.
    #[cfg(debug_assertions)]
    env_logger::init();

    tauri::Builder::default()
        // Every command listed here also needs its name in build.rs and an allow-<name>
        // permission in capabilities/default.json.
        .invoke_handler(tauri::generate_handler![
            commands::ping,
            commands::scan_listening_ports,
            commands::is_main_window_minimized,
            commands::get_process_details,
            commands::terminate_process
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    #[test]
    fn main_window_is_portsleuth_with_spec_sizes() {
        let conf: Value = serde_json::from_str(include_str!("../tauri.conf.json"))
            .expect("tauri.conf.json is valid JSON");
        assert_eq!(conf["productName"], "PortSleuth");
        let window = &conf["app"]["windows"][0];
        assert_eq!(window["title"], "PortSleuth");
        assert_eq!(window["width"], 1200);
        assert_eq!(window["height"], 760);
        assert_eq!(window["minWidth"], 960);
        assert_eq!(window["minHeight"], 600);
    }
}
