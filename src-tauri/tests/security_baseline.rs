//! Guards the C1.2 security baseline: no Tauri plugins, no broad capabilities, strict CSP.

use serde_json::Value;

const CARGO_TOML: &str = include_str!("../Cargo.toml");
const TAURI_CONF: &str = include_str!("../tauri.conf.json");
const CAPABILITY: &str = include_str!("../capabilities/default.json");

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
