---
name: design-review
description: "Use for every UI subchunk in the portsleuth repo."
---

# Design review

PortSleuth is a dense, dark-by-default operating-system utility, not a dashboard or a
marketing page (`docs/SPEC.md` section 6).

1. **Load the design skills.** Load `impeccable` (Operate mode) and `design-taste-frontend`.
   Apply the CLAUDE.md overrides: Lucide icons, bundled fonts, no remote assets, no
   marketing or hero patterns, no perpetual motion.
2. **Follow `docs/design/`** (from C3): tokens, type scale, colours and component rules there
   win over defaults from either skill.
3. **Check, on the changed screens:**
   1. **Density:** rows are compact but readable; no decorative cards, gradients or charts.
   2. **Hierarchy:** port and process name are scanned first; secondary data is quieter.
   3. **Data type:** ports, PIDs, addresses and paths use the mono font with tabular numerals.
   4. **Status colours** are used only for status (listening, partial metadata, error,
      danger), never as decoration.
   5. **Focus** is visible on every interactive element, in both themes.
   6. **Keyboard:** every action is reachable and the tab order is logical. The terminate
      dialog follows the `termination-safety` rules (Cancel focused, Enter does not terminate).
   7. **Reduced motion:** `prefers-reduced-motion` removes non-essential animation.
   8. **Window sizes:** works at 960x600 (no clipped controls, sensible truncation with full
      values on hover or in the details panel) and at a large window (1920x1080 and up)
      without awkward stretching.
4. **Screenshot** the browser mock (`npm run dev`) with `webapp-testing` if Python Playwright
   is installed. Otherwise add a "needs you" checklist for the user to review in the app.
5. **Report findings by severity** before committing: blocker, major, minor, nit. Fix
   blockers and majors in this subchunk; list the rest in the commit's Notes.
