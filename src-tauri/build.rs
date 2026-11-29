fn main() {
    // Listing the app commands makes Tauri generate allow-/deny- permissions for them, so a
    // command is denied unless a capability allows it. Keep in sync with generate_handler!.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "ping",
            "scan_listening_ports",
            "is_main_window_minimized",
            "get_process_details",
            "terminate_process",
        ]),
    ))
    .expect("tauri-build failed");
}
