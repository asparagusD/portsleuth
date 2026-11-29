// @vitest-environment node
// Edge extraction on an in-memory fixture (C7.4 audit): every case the builder once missed.
import { describe, expect, it } from 'vitest';
import { buildGraph } from './lib.mjs';

// Specifier quotes come from Q, so the builder never reads this file's fixture text as its own
// imports or invoke calls (it parses every .mjs in the repo).
const Q = "'";

const FIXTURE = {
  // HTML entry point loading the app with a root-absolute script path.
  'index.html': '<!doctype html><script type="module" src="/web/main.ts"></script>',
  // A query suffix (Vite ?raw) and a dynamic import.
  'web/main.ts': `import css from ${Q}./theme.css?raw${Q};\nconst lazy = () => import(${Q}./lazy${Q});\nexport { css, lazy };`,
  'web/lazy.ts': 'export const x = 1;',
  // CSS @import of a sibling and of a package (external).
  'web/theme.css': `@import ${Q}tailwindcss${Q};\n@import ${Q}./tokens.css${Q};\n:root { color: red; }`,
  'web/tokens.css': ':root { --x: 1; }',
  'web/api.ts': `import { invoke } from ${Q}@tauri-apps/api/core${Q};\nexport const p = () => invoke(${Q}ping${Q});`,
  // A Rust crate whose lib has its own name.
  'core/Cargo.toml': '[package]\nname = "core"\n\n[lib]\nname = "core_lib"\n',
  'core/src/lib.rs': [
    'mod commands;',
    'pub mod platform;',
    'pub use commands::guard;',
    'pub fn run() { tauri::Builder::default().invoke_handler(tauri::generate_handler![commands::ping]); }',
  ].join('\n'),
  'core/src/commands/mod.rs': [
    'pub mod guard;',
    '#[tauri::command]',
    'pub fn ping() {}',
    'fn current() { crate::platform::current::name(); }',
  ].join('\n'),
  'core/src/commands/guard.rs': 'pub fn check() {}',
  'core/src/user.rs': 'use crate::guard::check;\npub fn f() { check() }',
  'core/src/platform/mod.rs': [
    'pub mod linux;',
    'pub mod windows;',
    '#[cfg(target_os = "linux")]',
    'pub use linux as current;',
    '#[cfg(windows)]',
    'pub use windows as current;',
    'pub trait Adapter {}',
  ].join('\n'),
  'core/src/platform/linux.rs': 'use super::Adapter;\npub fn name() {}',
  // super:: inside an inline test module points at this file, not at its parent.
  'core/src/platform/windows.rs': [
    'use super::Adapter;',
    'pub fn name() {}',
    '#[cfg(test)]',
    'mod tests {',
    '    use super::*;',
    '    use super::name;',
    '}',
  ].join('\n'),
  'core/src/main.rs': 'fn main() { core_lib::run() }',
  'core/examples/demo.rs': 'use core_lib::platform::Adapter;\nfn main() {}',
  'core/tests/base.rs':
    'const LIB: &str = include_str!("../src/lib.rs");\nconst CFG: &str = include_str!("../Cargo.toml");',
};

function graph() {
  const files = Object.keys(FIXTURE).sort();
  const purposes = Object.fromEntries(files.map((f) => [f, `fixture ${f}`]));
  return buildGraph({ files, read: (f) => FIXTURE[f], purposes });
}

const edges = () => graph().edges.map((e) => `${e.from} -> ${e.to} (${e.kind})`);

describe('repo graph edges', () => {
  it('links an HTML entry point to its module script', () => {
    expect(edges()).toContain('index.html -> web/main.ts (import)');
  });

  it('resolves imports with a query suffix and dynamic imports', () => {
    expect(edges()).toContain('web/main.ts -> web/theme.css (import)');
    expect(edges()).toContain('web/main.ts -> web/lazy.ts (import)');
    expect(edges().some((e) => e.includes('unresolved'))).toBe(false);
  });

  it('follows CSS @import to local files only', () => {
    expect(edges()).toContain('web/theme.css -> web/tokens.css (import)');
    expect(graph().nodes.find((n) => n.path === 'web/theme.css').externals).toEqual([
      'tailwindcss',
    ]);
  });

  it('links invoke calls to commands registered in another file', () => {
    const g = graph();
    expect(g.commands).toEqual([
      {
        name: 'ping',
        definedIn: ['core/src/commands/mod.rs'],
        registeredIn: ['core/src/lib.rs'],
        invokedFrom: ['web/api.ts'],
      },
    ]);
    expect(edges()).toContain('core/src/lib.rs -> core/src/commands/mod.rs (registers)');
    expect(edges()).toContain('web/api.ts -> core/src/commands/mod.rs (invoke)');
  });

  it('resolves super:: to the parent module, but not from an inline test module', () => {
    expect(edges()).toContain('core/src/platform/linux.rs -> core/src/platform/mod.rs (use)');
    expect(edges()).toContain('core/src/platform/windows.rs -> core/src/platform/mod.rs (use)');
    expect(edges().filter((e) => e.startsWith('core/src/platform/windows.rs ->'))).toEqual([
      'core/src/platform/windows.rs -> core/src/platform/mod.rs (use)',
    ]);
  });

  it('resolves module re-exports, including cfg-split aliases', () => {
    expect(edges()).toContain('core/src/user.rs -> core/src/commands/guard.rs (use)');
    expect(edges()).toContain('core/src/commands/mod.rs -> core/src/platform/linux.rs (use)');
    expect(edges()).toContain('core/src/commands/mod.rs -> core/src/platform/windows.rs (use)');
  });

  it('resolves the library crate name from the binary, examples and tests', () => {
    expect(edges()).toContain('core/src/main.rs -> core/src/lib.rs (use)');
    expect(edges()).toContain('core/examples/demo.rs -> core/src/platform/mod.rs (use)');
  });

  it('links include_str! to the included files', () => {
    expect(edges()).toContain('core/tests/base.rs -> core/src/lib.rs (include)');
    expect(edges()).toContain('core/tests/base.rs -> core/Cargo.toml (include)');
  });
});
