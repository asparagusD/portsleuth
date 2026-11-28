//! Prints one scan as pretty JSON, for manual checks and the G1 cross-check:
//! `cargo run --manifest-path src-tauri/Cargo.toml --example scan_json`.
//! With `--bench <runs>`, times that many scans through the same budgeted path as the
//! `scan_listening_ports` command and prints min / median / max (docs/BENCHMARKS.md).

use std::process::ExitCode;
use std::time::Instant;

use portsleuth_lib::platform::CurrentAdapter;
use portsleuth_lib::scan::scan_with_budget;

fn main() -> ExitCode {
    // Scan timing is logged at debug level: RUST_LOG=portsleuth_lib=debug shows it.
    env_logger::init();
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.as_slice() {
        [] => print_one(),
        [flag, runs] if flag == "--bench" => match runs.parse::<usize>() {
            Ok(runs) if runs > 0 => bench(runs),
            _ => usage(),
        },
        _ => usage(),
    }
}

fn usage() -> ExitCode {
    eprintln!("usage: scan_json [--bench <runs>]");
    ExitCode::FAILURE
}

fn print_one() -> ExitCode {
    match scan_with_budget(CurrentAdapter) {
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

fn bench(runs: usize) -> ExitCode {
    let mut times_ms = Vec::with_capacity(runs);
    let mut sockets = 0;
    for _ in 0..runs {
        let started = Instant::now();
        match scan_with_budget(CurrentAdapter) {
            Ok(result) => sockets = result.sockets.len(),
            Err(err) => {
                eprintln!("{err}");
                return ExitCode::FAILURE;
            }
        }
        times_ms.push(started.elapsed().as_secs_f64() * 1000.0);
    }
    times_ms.sort_by(f64::total_cmp);
    let median = if runs % 2 == 1 {
        times_ms[runs / 2]
    } else {
        (times_ms[runs / 2 - 1] + times_ms[runs / 2]) / 2.0
    };
    println!(
        "runs {runs}, sockets {sockets}, min {:.1} ms, median {median:.1} ms, max {:.1} ms",
        times_ms[0],
        times_ms[runs - 1]
    );
    ExitCode::SUCCESS
}
