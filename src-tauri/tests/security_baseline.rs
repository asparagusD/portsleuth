//! Guards the security baseline: no Tauri plugins, no broad capabilities, every command
//! behind an allow-<command> permission, strict CSP.

use serde_json::Value;

const CARGO_TOML: &str = include_str!("../Cargo.toml");
const TAURI_CONF: &str = include_str!("../tauri.conf.json");
const CAPABILITY: &str = include_str!("../capabilities/default.json");
const BUILD_RS: &str = include_str!("../build.rs");
const LIB_RS: &str = include_str!("../src/lib.rs");
const VITE_CONFIG: &str = include_str!("../../vite.config.ts");

/// Commands listed in build.rs `AppManifest::commands(&[...])`.
fn manifest_commands() -> Vec<String> {
    let start = BUILD_RS
        .find(".commands(&[")
        .expect("build.rs lists app commands")
        + 12;
    let end = start + BUILD_RS[start..].find(']').unwrap();
    BUILD_RS[start..end]
        .split(',')
        .map(|c| c.trim().trim_matches('"').to_owned())
        .filter(|c| !c.is_empty())
        .collect()
}

fn conf() -> Value {
    serde_json::from_str(TAURI_CONF).expect("tauri.conf.json is valid JSON")
}

fn directives(csp: &str) -> Vec<(&str, Vec<&str>)> {
    csp.split(';')
        .map(str::trim)
        .filter(|d| !d.is_empty())
        .map(|d| {
            let mut parts = d.split_whitespace();
            (parts.next().unwrap(), parts.collect())
        })
        .collect()
}

fn sources<'a>(csp: &'a str, name: &str) -> Vec<&'a str> {
    directives(csp)
        .into_iter()
        .find(|(n, _)| *n == name)
        .unwrap_or_else(|| panic!("CSP has no {name} directive"))
        .1
}

#[test]
fn no_tauri_plugins_are_linked() {
    assert!(
        !CARGO_TOML.contains("tauri-plugin"),
        "Cargo.toml must not depend on any tauri-plugin-* crate"
    );
}

#[test]
fn capability_grants_no_plugin_or_default_sets() {
    let cap: Value = serde_json::from_str(CAPABILITY).expect("capability is valid JSON");
    assert_eq!(cap["windows"], serde_json::json!(["main"]));
    for perm in cap["permissions"].as_array().expect("permissions array") {
        let perm = perm.as_str().expect("permission is a string");
        assert_ne!(perm, "core:default", "grant specific core permissions only");
        assert!(
            !perm.contains(':') || perm.starts_with("core:"),
            "plugin permission {perm} is not allowed"
        );
        if !perm.contains(':') {
            let command = perm
                .strip_prefix("allow-")
                .unwrap_or_else(|| panic!("app permission {perm} must be allow-<command>"));
            // Tauri names a command's permission with `_` turned into `-`
            // (scan_listening_ports -> allow-scan-listening-ports).
            assert!(
                manifest_commands()
                    .iter()
                    .any(|c| c.replace('_', "-") == command),
                "{perm} has no matching command in build.rs"
            );
        }
    }
    assert_eq!(
        conf()["app"]["security"]["capabilities"],
        serde_json::json!(["default"])
    );
}

#[test]
fn production_csp_is_strict_and_local() {
    let csp = conf()["app"]["security"]["csp"]
        .as_str()
        .expect("csp is set")
        .to_owned();
    assert!(!csp.contains("unsafe-"), "no unsafe-* sources: {csp}");
    for name in [
        "default-src",
        "script-src",
        "style-src",
        "img-src",
        "font-src",
    ] {
        assert_eq!(
            sources(&csp, name),
            ["'self'"],
            "{name} must be 'self' only"
        );
    }
    assert_eq!(
        sources(&csp, "connect-src"),
        ["ipc:", "http://ipc.localhost"]
    );
    for name in ["object-src", "base-uri", "form-action", "frame-ancestors"] {
        assert_eq!(sources(&csp, name), ["'none'"], "{name} must be 'none'");
    }
}

#[test]
fn dev_csp_only_adds_hmr_needs() {
    let security = &conf()["app"]["security"];
    let csp = security["csp"].as_str().unwrap();
    let dev = security["devCsp"].as_str().expect("devCsp is set");
    assert!(
        !dev.contains("unsafe-"),
        "no unsafe-* sources in dev: {dev}"
    );
    for ((name, prod_sources), (dev_name, dev_sources)) in
        directives(csp).into_iter().zip(directives(dev))
    {
        assert_eq!(
            name, dev_name,
            "devCsp must list the same directives in the same order"
        );
        let extra: Vec<_> = dev_sources
            .iter()
            .filter(|s| !prod_sources.contains(s))
            .collect();
        match name {
            "script-src" => assert!(
                extra.iter().all(|s| s.starts_with("'sha256-")),
                "dev script-src may only add hashes: {extra:?}"
            ),
            "connect-src" => assert_eq!(extra, [&"ws://localhost:1420"]),
            // Vite's dev server injects CSS as <style> tags; it tags them with one fixed nonce.
            "style-src" => {
                assert_eq!(extra.len(), 1, "dev style-src may add one nonce: {extra:?}");
                let nonce = extra[0]
                    .strip_prefix("'nonce-")
                    .and_then(|n| n.strip_suffix('\''))
                    .expect("dev style-src may only add a nonce");
                assert!(
                    VITE_CONFIG.contains(&format!("DEV_STYLE_NONCE = '{nonce}'")),
                    "vite.config.ts must define the same nonce"
                );
                assert!(
                    VITE_CONFIG
                        .contains("html: command === 'serve' ? { cspNonce: DEV_STYLE_NONCE }"),
                    "the nonce must be used only by the dev server, never in builds"
                );
            }
            _ => assert!(extra.is_empty(), "dev must not loosen {name}: {extra:?}"),
        }
    }
}

#[test]
fn prototype_is_frozen_and_no_global_tauri() {
    let app = &conf()["app"];
    assert_eq!(app["security"]["freezePrototype"], true);
    assert_ne!(app["withGlobalTauri"], true);
}

#[test]
fn installer_is_unsigned_per_user_and_has_no_updater() {
    let bundle = &conf()["bundle"];
    assert_eq!(bundle["active"], true, "bundling stays on");
    let targets: Vec<&str> = bundle["targets"]
        .as_array()
        .expect("bundle.targets is an explicit list, not \"all\"")
        .iter()
        .map(|t| t.as_str().unwrap())
        .collect();
    assert!(targets.contains(&"nsis"), "the NSIS installer is built");
    assert!(
        targets.iter().all(|t| ["nsis", "msi"].contains(t)),
        "Windows installers only: {targets:?}"
    );
    let windows = &bundle["windows"];
    // Per-user install: no UAC prompt (constraint 2).
    assert_eq!(windows["nsis"]["installMode"], "currentUser");
    // No signing: no certificate, no sign command (SPEC section 10).
    for key in ["certificateThumbprint", "signCommand", "timestampUrl"] {
        assert!(
            windows[key].is_null(),
            "bundle.windows.{key} must stay unset"
        );
    }
    assert!(
        bundle["createUpdaterArtifacts"].is_null() && conf()["plugins"].is_null(),
        "no updater artifacts and no plugin config (constraint 6)"
    );
}

#[test]
fn webview2_background_networking_stays_off() {
    // Setting additionalBrowserArgs replaces wry's defaults, so they are listed again here.
    // These switches stop WebView2's periodic background connections (C9.3 finding F3).
    let conf = conf();
    let args: Vec<&str> = conf["app"]["windows"][0]["additionalBrowserArgs"]
        .as_str()
        .expect("the main window sets additionalBrowserArgs")
        .split_whitespace()
        .collect();
    for required in [
        "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection",
        "--disable-background-networking",
        "--disable-component-update",
        "--disable-domain-reliability",
        "--no-pings",
    ] {
        assert!(
            args.contains(&required),
            "additionalBrowserArgs must keep {required}"
        );
    }
    assert!(
        !args.iter().any(|a| a.starts_with("--remote-debugging")),
        "no remote debugging in the shipped config"
    );
}

#[test]
fn app_version_matches_in_every_manifest() {
    let conf = conf();
    let version = conf["version"]
        .as_str()
        .expect("tauri.conf.json has a version");
    let package: Value =
        serde_json::from_str(include_str!("../../package.json")).expect("package.json is JSON");
    assert_eq!(package["version"], version, "package.json version");
    assert!(
        CARGO_TOML.contains(&format!("\nversion = \"{version}\"\n")),
        "Cargo.toml [package] version must be {version}"
    );
}

#[test]
fn every_registered_command_is_in_the_permission_manifest() {
    // Built with concat! so the repo graph does not read this test as a command registration.
    let marker = concat!("generate_handler", "![");
    let start = LIB_RS.find(marker).expect("lib.rs registers commands") + marker.len();
    let end = start + LIB_RS[start..].find(']').unwrap();
    let registered: Vec<String> = LIB_RS[start..end]
        .split(',')
        .map(|c| c.trim().rsplit("::").next().unwrap().to_owned())
        .filter(|c| !c.is_empty())
        .collect();
    assert_eq!(
        registered,
        manifest_commands(),
        "registered commands and build.rs commands must match"
    );
}

/// Every `.rs` file under `dir`, recursively.
fn rust_sources(dir: &std::path::Path, out: &mut Vec<std::path::PathBuf>) {
    for entry in std::fs::read_dir(dir).expect("read source dir") {
        let path = entry.expect("dir entry").path();
        if path.is_dir() {
            rust_sources(&path, out);
        } else if path.extension().is_some_and(|e| e == "rs") {
            out.push(path);
        }
    }
}

#[test]
fn no_code_reads_command_lines_environment_or_process_memory() {
    // CLAUDE.md constraint 5. These sysinfo calls read command lines, environment, working
    // directory or root (from process memory), or refresh everything at once.
    let banned = [
        "with_cmd",
        "with_environ",
        "with_cwd",
        "with_root",
        ".cmd()",
        ".environ()",
        ".cwd()",
        ".root()",
        "everything()",
        "new_all(",
        "refresh_all(",
        "std::env::vars",
        "env::var(",
    ];
    let mut files = Vec::new();
    rust_sources(
        &std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src"),
        &mut files,
    );
    assert!(files.len() > 5, "found the backend sources");
    for file in files {
        let text = std::fs::read_to_string(&file).expect("read source");
        for pattern in banned {
            assert!(
                !text.contains(pattern),
                "{} contains `{pattern}`",
                file.display()
            );
        }
    }
}

#[test]
fn terminate_has_one_os_call_site_and_no_shell_or_elevation() {
    // CLAUDE.md constraints 2 and 4: one narrow terminate path, no shell, no privilege changes.
    let banned = [
        "taskkill",
        "runas",
        "ShellExecute",
        "AdjustTokenPrivileges",
        "SeDebugPrivilege",
        "cmd.exe",
        "powershell",
    ];
    let src = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    let mut files = Vec::new();
    rust_sources(&src, &mut files);
    let mut terminate_sites = Vec::new();
    for file in files {
        // Code only: doc comments may say "no shell, no taskkill".
        let text: String = std::fs::read_to_string(&file)
            .expect("read source")
            .lines()
            .filter(|line| !line.trim_start().starts_with("//"))
            .collect::<Vec<_>>()
            .join(
                "
",
            );
        for pattern in banned {
            assert!(
                !text.to_lowercase().contains(&pattern.to_lowercase()),
                "{} contains `{pattern}`",
                file.display()
            );
        }
        if text.contains("TerminateProcess(") {
            terminate_sites.push(file.strip_prefix(&src).unwrap().to_owned());
        }
    }
    assert_eq!(
        terminate_sites,
        [std::path::Path::new("platform")
            .join("windows")
            .join("terminate.rs")],
        "TerminateProcess is called only by the Windows terminate module"
    );
}

#[test]
fn terminate_command_takes_only_a_pid_and_the_expected_identity() {
    let commands = include_str!("../src/commands/mod.rs");
    let signature = "pub async fn terminate_process(\n    pid: u32,\n    expected: ProcessIdentity,\n) -> Result<OperationResult, AppError> {";
    assert!(
        commands.contains(signature),
        "terminate_process must take exactly (pid, expected)"
    );
}
