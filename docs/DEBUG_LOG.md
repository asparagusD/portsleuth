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

## 2026-11-28 · C0.3 · `#[cfg(windows)] mod windows;` produced no graph edge
- Reproduce: `node tools/repo_graph/build.mjs` on a fixture repo; `platform/mod.rs -> platform/windows.rs` missing from the `mod` edges.
- Root cause: the `mod` regex required `mod` (or `pub`) at the start of the line, so an attribute on the same line blocked the match.
- Fix: allow leading `#[...]` attributes in the regex in `tools/repo_graph/lib.mjs`; fixed before the first graph commit, 188ba70.
- Recognize it next time: a cfg-gated platform module is missing from `REPO_MAP.md` or from `graph:query` on its parent.
