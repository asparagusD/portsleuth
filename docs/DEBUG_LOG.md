# PortSleuth debug log

Step 7 of the `debug-protocol` skill: one entry per failure that needed investigation,
newest first. The fix commit hash goes in the entry once it exists.

## Template

```
## YYYY-MM-DD · C<n>.<m> · <symptom in one line>
- Reproduce: <command + error>
- Root cause: <what was actually wrong>
- Fix: <what changed, commit hash>
- Recognize it next time: <the tell-tale sign>
```

## Entries

## 2026-11-28 · C1.5 · First mock-backend test timed out under fake timers
- Reproduce: `npx vitest run`; "ping answers from the mock after the 300 ms delay" failed with "Test timed out in 5000ms" while later mock tests with the same timing passed.
- Root cause: the first call pays for loading `./mock/backend` through its dynamic import, so its 300 ms `setTimeout` was registered after the fake clock had already advanced, and never fired.
- Fix: preload the mock module in `beforeAll` in `src/lib/api.test.ts`; assertions unchanged. Same commit as C1.5.
- Recognize it next time: only the first test in a fake-timer group hangs, and the code under test reaches a module through `import()`.

## 2026-11-28 · C1.2 · devCsp not enforced under `tauri dev` (backfilled)
- Reproduce: WebView2 DevTools on the dev window showed no CSP; an inline script and `eval` both ran.
- Root cause: Tauri 2.12.5 applies `csp`/`devCsp` only in `get_asset` (tauri `src/manager/mod.rs`), i.e. to files it serves itself; in dev the webview loads Vite's URL directly.
- Fix: the Vite dev server sends `devCsp` (read from `tauri.conf.json`) as a header, with `Cache-Control: no-store`; 579f986.
- Recognize it next time: a CSP change has no effect in dev, or the page has no CSP header or meta tag.

## 2026-11-28 · C0.3 · `#[cfg(windows)] mod windows;` produced no graph edge
- Reproduce: `node tools/repo_graph/build.mjs` on a fixture repo; `platform/mod.rs -> platform/windows.rs` missing from the `mod` edges.
- Root cause: the `mod` regex required `mod` (or `pub`) at the start of the line, so an attribute on the same line blocked the match.
- Fix: allow leading `#[...]` attributes in the regex in `tools/repo_graph/lib.mjs`; fixed before the first graph commit, 188ba70.
- Recognize it next time: a cfg-gated platform module is missing from `REPO_MAP.md` or from `graph:query` on its parent.
