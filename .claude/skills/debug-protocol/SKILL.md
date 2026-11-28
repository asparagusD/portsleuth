---
name: debug-protocol
description: "Use whenever a build, test, lint, check, CI run or manual check fails in the portsleuth repo."
---

# Debug protocol

Seven steps, in order. No fix without evidence.

1. **Reproduce.** Record the exact command, its full output, and expected vs actual
   behaviour. If it does not reproduce, say so. Do not "fix" something you cannot reproduce.
2. **Isolate.** Decide which layer fails: Rust backend, the IPC bridge (Tauri command,
   serialization, `src/lib/api.ts`), or React. Run `npm run graph:query -- <file>` on the
   failing file to see its neighbours and the commands it calls.
3. **Hypothesize.** Write up to 3 ranked hypotheses. For each, name the evidence that would
   confirm it and the evidence that would refute it.
4. **Instrument.** Gather that evidence with targeted logging or a focused failing test.
   Change no behaviour yet.
5. **Fix.** Make the smallest change the evidence supports.
6. **Verify.** Rerun the failing command, then the standard checks (`npm run verify`).
   Remove all temporary logging.
7. **Record.** Add an entry to `docs/DEBUG_LOG.md` (from C0.5): date, symptom, root cause,
   fix, how verified, and the commit.

## Stop rule

Stop and report to the user, with the evidence so far, when either:
- 3 hypotheses have been refuted, or
- the same error appears twice after a "fix".

## Never

- Skip, delete or weaken a test to make it pass.
- Add `#[allow(...)]`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable` or similar to hide a problem.
- Downgrade a dependency without saying why in the commit and the debug log.

Fixes are their own commits (`fix(<scope>): ...`, via the `atomic-commit` skill), separate
from feature work.
