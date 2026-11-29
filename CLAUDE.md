# PortSleuth: instructions for Claude Code

## Project

PortSleuth is a small Tauri 2 + React + TypeScript + Rust desktop utility. It lists listening
TCP ports and the processes that own them, and can terminate a process only after explicit
confirmation. `docs/SPEC.md` is the source of truth; when this file and the spec disagree,
follow the spec and flag the conflict. Windows 10/11 x64 comes first. Linux comes later
behind the Rust platform adapter. macOS is out of scope. Progress is tracked in
`docs/PROGRESS.md`, failures in `docs/DEBUG_LOG.md` and measurements in `docs/BENCHMARKS.md`.
The GitHub repo is **public**: never commit secrets, personal paths or machine details.

## Commands

| Command | What it does | Available |
|---|---|---|
| `npm run verify` | All standard checks (below), in order | C1 |
| `npm run tauri dev` | Run the desktop app with the real Rust backend | C1 |
| `npm run dev` | Vite dev server in a browser with a mock backend (no Tauri); `?fixture=empty\|error\|large`; `?preview=token-preview` shows every token and primitive | C1 |
| `npm run graph` | Rebuild `docs/repo-graph/graph.json` and `REPO_MAP.md` | now |
| `npm run graph:query -- <file>` | Purpose, imports, dependents, Tauri commands of one file | now |
| `npm run graph:check` | Fail if the graph is stale or a file lacks a purpose | now |

Commands marked C1 do not exist until the scaffold chunk; do not claim to have run them before then.

## Hard constraints

1. Never terminate automatically or because a filter matches; explicit confirmation always; no "kill all".
2. Never escalate privileges; no UAC prompts.
3. Re-check identity (pid + startTime + exePath) right before terminating; never terminate
   PortSleuth, a process PortSleuth started (e.g. its WebView2 child), a process more
   privileged than PortSleuth (higher integrity level, e.g. elevated), PID 0/4 or critical
   Windows processes (csrss, wininit, winlogon, services, lsass, smss in System32).
4. Frontend never runs shell commands; only `src/lib/api.ts` calls `invoke`; backend uses OS
   APIs or fixed commands with separate args; no shell plugin.
5. Never invent data; "Unavailable" for inaccessible fields; never read command lines,
   environment variables or secrets.
6. Local-first and $0: no network calls, telemetry, accounts, paid services or signing purchases.
7. Never claim something works unless it was run; never invent versions, APIs or flags; new
   deps maintained and ≥2 weeks old.

## Security model

- No Tauri plugins at all; adding one needs the user's OK, and never the shell plugin.
- One capability (`src-tauri/capabilities/default.json`, main window) listed explicitly in `tauri.conf.json`; it grants no `core:default` set, and each permission added later is named with its reason.
- Production CSP is `'self'`-only with IPC as the sole `connect-src` and no `unsafe-*`. `devCsp` adds only the React Refresh preamble hash, Vite's HMR websocket and one fixed `style-src` nonce for Vite's injected dev CSS (`DEV_STYLE_NONCE`, serve only), and the Vite dev server sends it itself because Tauri injects no CSP in dev.
- Vite inlines no assets (`assetsInlineLimit: 0`); `freezePrototype` is on and `withGlobalTauri` stays off.
- `src-tauri/tests/security_baseline.rs` enforces all of this; never weaken a test to make a change pass.

## Working method

- One subchunk = one commit (≤ ~200 changed lines excluding generated/vendored files; split
  into a/b commits when larger). Tests go in the same commit as the code they cover.
- Run the standard checks before every commit. Stage explicit paths; never `git add -A` or `.`.
- After any structural change (files added, removed, renamed, imports changed), run
  `npm run graph` and commit the regenerated graph in the same commit.
- Tick the matching line in `docs/PROGRESS.md` in the same commit.
- On any failure, follow the `debug-protocol` skill.
- If a chunk runs more than 50% over its estimate, stop and propose cuts before continuing.
- Claude Code cannot click in the desktop window. GUI checks are written as a "needs you"
  checklist, and the subchunk waits for the user's results before it is ticked.

## Standard checks

`npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run test`,
`npm run check:no-mock` (production build contains no browser mock), `npm run rust:fmt`,
`npm run rust:lint`, `npm run rust:test`, `npm run graph:check`. All of them run, in that order and
stopping at the first failure, through `npm run verify` (from C1.4). `npm run format` applies Prettier.

## Commit format

Verbatim:

```
<type>(<scope>): <imperative summary, ≤72 chars>

Chunk: C<n>.<m>
What:
- ...
Why:
- ...
How verified:
- ...
Notes:
- ...
```

- Types: `feat` `fix` `refactor` `test` `docs` `style` `chore` `build` `ci` `perf`.
- Scopes: `tooling` `graph` `scaffold` `build` `ci` `scan` `process` `state` `ui` `design`
  `terminate` `docs` `progress` `release`.
- Merge commits: `merge(C<n>): <chunk title>`.
- End every commit message with the Co-Authored-By line the session provides.

## Git workflow

- C0 works on `main`. From C1 on, each chunk gets a branch `chunk/C<n>-<slug>` cut from an
  up-to-date `main`.
- Closer for each chunk:
  1. Standard checks green; self-review of `git diff main...HEAD`.
  2. `gh pr create` (body: subchunk list, how verified, needs-you results).
  3. `gh pr checks --watch`.
  4. `gh pr merge --merge --delete-branch --subject "merge(C<n>): <title>"`.
  5. `git switch main && git pull`.

## Shared concepts

- **Listening socket:** one OS TCP endpoint in LISTEN state: local address, port, owning PID.
- **Binding group:** the sockets sharing (port, PID), e.g. `0.0.0.0:3000` and `[::]:3000`, shown as one row.
- **Metadata status:** `available` | `partial` (some fields Unavailable) | `permission_denied` | `unknown` (no PID or process gone).
- **Process identity:** (pid, startTime, exePath), captured at scan time and re-checked before termination.
- **Protected process:** PortSleuth itself, any process it started (PortSleuth's PID in its parent chain), any process at a higher integrity level than PortSleuth, PID 0/4, or a critical System32 process (constraint 3); never terminable.
- **Repo graph:** `docs/repo-graph/`, generated from the code plus `purposes.json`, kept current by `graph:check`.

## Skills

- **impeccable** and **design-taste-frontend**: load both before ANY UI or styling work.
  - Taste skill: apply its anti-generic rules; ignore its marketing-site, hero, bento and
    perpetual-motion patterns. Dials (density 8, motion 2, variance 2) and the full
    overrides are in `docs/design/DESIGN.md`.
  - Taste overrides for this project: icons are Lucide (spec), not Phosphor or Radix;
    no picsum or other remote placeholders; fonts are bundled locally.
  - Impeccable: PortSleuth is an Operate surface. Keep reports local (`REPORTS OFF`). Never
    run `/impeccable hooks on`, `live` or `doctor` auto-fixes, and don't take its update
    prompts. Ignore its advice to add error tracking, RUM, CDNs or remote fonts (constraint 6).
  - Impeccable's context lives in `docs/design/` (`PRODUCT.md`, `DESIGN.md`, `SHAPE.md`,
    `BRIEF.md`). Its launcher only looks at the repo root and reports "no PRODUCT.md", so
    read those files directly instead.
- **design-review**: every UI subchunk.
- **termination-safety**: any code that terminates processes or reads process metadata.
- **atomic-commit**: before every commit.
- **debug-protocol**: on any failure.
- **repo-graph**: structural changes, and before risky edits.
- **webapp-testing** (installed; needs Python Playwright): screenshots of the browser mock.
