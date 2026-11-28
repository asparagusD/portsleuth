---
name: atomic-commit
description: "Use before every git commit in the portsleuth repo."
---

# Atomic commit

One subchunk = one commit. Follow these steps in order; stop at the first failure and switch
to the `debug-protocol` skill.

1. **Standard checks green.** Run `npm run verify` (from C1; before that, `npm run graph:check`).
   Every check must pass. Never commit on red, and never skip a check.
2. **Graph.** If any file was added, removed or renamed, or its imports changed: update
   `docs/repo-graph/purposes.json`, run `npm run graph`, then `npm run graph:check`
   (`repo-graph` skill).
3. **Progress.** Tick the matching subchunk line in `docs/PROGRESS.md` (C0.5 onwards).
4. **Stage explicit paths.** `git add <path> <path> ...`. Never `git add -A`, `git add .` or
   `git commit -a`. Never stage `.env*`, `.claude/settings.local.json` or build output.
5. **Review.** Read `git diff --staged --stat`, then `git diff --staged` in full. Look for
   debug logging, stray files, secrets, personal paths, and changes outside the subchunk.
   Confirm `git status --short` shows nothing unintended left unstaged.
6. **Size check.** More than ~200 changed lines (excluding generated graph files and vendored
   skills)? Split into `C<n>.<m>a` / `C<n>.<m>b` commits. Each part must pass the checks on its own.
7. **Commit** with the exact format from CLAUDE.md:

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

   "How verified" lists only commands that were actually run, with their results.
   End with the Co-Authored-By line the session provides.
8. **Push.** `git push` (on C0 `main`; afterwards the chunk branch). Confirm with
   `git status -sb` that the branch is up to date with its remote.
