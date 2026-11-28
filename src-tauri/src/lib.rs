#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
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
