// Shared core for the repo graph tools: file collection, purpose lookup,
// edge extraction (TS/JS imports, Rust mod/use, Tauri commands, invoke calls)
// and deterministic rendering of graph.json and REPO_MAP.md.
// Dependency-free: Node built-ins and the `git` CLI only.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

export const OUT_DIR = 'docs/repo-graph';
export const PURPOSES_FILE = `${OUT_DIR}/purposes.json`;
export const GRAPH_FILE = `${OUT_DIR}/graph.json`;
export const MAP_FILE = `${OUT_DIR}/REPO_MAP.md`;

export const ROOT = toPosix(
  execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(),
);

// ---------------------------------------------------------------- helpers

function toPosix(p) {
  return p.replace(/\\/g, '/');
}

// Codepoint order, independent of locale, so output is identical everywhere.
export function cmp(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

const uniqSorted = (xs) => [...new Set(xs)].sort(cmp);

function abs(rel) {
  return path.join(ROOT, rel);
}

function readText(rel) {
  return readFileSync(abs(rel), 'utf8').replace(/\r\n?/g, '\n');
}

/** Normalize a user-supplied path (absolute, ./x, backslashes) to repo-relative posix. */
export function normalizePath(p) {
  const posix = toPosix(p);
  const rel = path.isAbsolute(p) ? toPosix(path.relative(ROOT, p)) : posix;
  return path.posix.normalize(rel).replace(/^\.\//, '');
}

// ---------------------------------------------------------------- files

/** Tracked plus untracked-but-not-ignored files that exist on disk. */
export function listFiles() {
  const out = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const files = out.split('\0').filter(Boolean).map(toPosix);
  // Generated outputs are always part of the graph, even before the first build.
  files.push(GRAPH_FILE, MAP_FILE);
  return uniqSorted(files).filter((f) => f === GRAPH_FILE || f === MAP_FILE || existsSync(abs(f)));
}

// ---------------------------------------------------------------- purposes

export function loadPurposes() {
  if (!existsSync(abs(PURPOSES_FILE))) return {};
  return JSON.parse(readText(PURPOSES_FILE));
}

/** Split purposes into exact keys and "dir/**" group keys (longest first). */
function indexPurposes(purposes) {
  const exact = new Map();
  const groups = [];
  for (const [key, value] of Object.entries(purposes)) {
    if (key.endsWith('/**')) groups.push({ key, prefix: key.slice(0, -2), purpose: value });
    else exact.set(key, value);
  }
  groups.sort((a, b) => b.prefix.length - a.prefix.length || cmp(a.key, b.key));
  return { exact, groups };
}

// ---------------------------------------------------------------- layers

const LAYER_RULES = [
  [
    'ui',
    /^src\/(components|pages|views|routes|styles?|assets)\/|^src\/(App|main)\.[jt]sx?$|^src\/[^/]+\.css$/,
  ],
  ['state', /^src\/(state|store|stores|hooks)\//],
  // src/lib/api.ts is the single invoke caller; types.ts is the IPC contract; mock/ stands in for it.
  ['api', /^src\/(api|ipc)\/|^src\/lib\/(tauri[^/]*|api\.ts|types\.ts)$|^src\/lib\/mock\//],
  ['commands', /^src-tauri\/src\/(commands\/|lib\.rs$|main\.rs$)/],
  ['platform', /^src-tauri\/src\/platform\//],
  ['backend', /^src-tauri\//],
  ['frontend', /^src\//],
  ['tooling', /^(tools|scripts)\//],
  ['docs', /^docs\//],
  ['agent', /^\.claude\/|^CLAUDE\.md$|^skills-lock\.json$/],
  ['config', /./],
];

export function layerOf(p) {
  return LAYER_RULES.find(([, re]) => re.test(p))[0];
}

// The app's call chain, in order; these get Mermaid subgraphs.
const FLOW_LAYERS = [
  ['ui', 'UI'],
  ['state', 'State'],
  ['api', 'API client'],
  ['commands', 'Tauri commands'],
  ['platform', 'Platform adapters'],
];
const EXTRA_LAYERS = [
  ['frontend', 'Frontend (other)'],
  ['backend', 'Backend (other)'],
  ['tooling', 'Tooling'],
];

// ---------------------------------------------------------------- JS/TS edges

const JS_EXT = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const RESOLVE_EXTS = ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css'];

function stripJsComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
}

function jsSpecifiers(src) {
  const specs = [];
  const res = [
    /\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"\n]+)['"]/g,
    /\bimport\s*['"]([^'"\n]+)['"]/g,
    /\b(?:import|require)\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g,
  ];
  for (const re of res) for (const m of src.matchAll(re)) specs.push(m[1]);
  return uniqSorted(specs);
}

function jsInvokes(src) {
  const names = [];
  for (const m of src.matchAll(/\binvoke\s*(?:<[^>()]*>)?\s*\(\s*['"`]([A-Za-z_]\w*)['"`]/g)) {
    names.push(m[1]);
  }
  return uniqSorted(names);
}

function resolveJs(from, spec, fileSet) {
  let base;
  if (spec.startsWith('./') || spec.startsWith('../')) {
    base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  } else if (spec.startsWith('@/')) {
    base = `src/${spec.slice(2)}`;
  } else {
    return null; // package or node: builtin
  }
  const candidates = [base];
  // ESM TypeScript writes './x.js' for './x.ts'.
  if (/\.(m?js|jsx)$/.test(base)) {
    const stem = base.replace(/\.(m?js|jsx)$/, '');
    candidates.push(`${stem}.ts`, `${stem}.tsx`, `${stem}.mts`);
  }
  for (const ext of RESOLVE_EXTS) candidates.push(base + ext);
  for (const ext of RESOLVE_EXTS) candidates.push(`${base}/index${ext}`);
  return candidates.find((c) => fileSet.has(c)) ?? `${base} (unresolved)`;
}

// ---------------------------------------------------------------- Rust edges

function stripRustComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

/** Nearest ancestor directory holding Cargo.toml, as "<crate>/src". */
function crateSrcOf(file, fileSet) {
  let dir = path.posix.dirname(file);
  while (dir && dir !== '.') {
    const cargo = dir === '' ? 'Cargo.toml' : `${dir}/Cargo.toml`;
    if (fileSet.has(cargo)) return `${dir}/src`;
    dir = path.posix.dirname(dir);
  }
  return fileSet.has('Cargo.toml') ? 'src' : null;
}

/** "a::b" module path of a Rust file relative to its crate's src dir. */
function rustModulePath(file, crateSrc) {
  let rel = file.slice(crateSrc.length + 1).replace(/\.rs$/, '');
  if (rel === 'lib' || rel === 'main') return '';
  rel = rel.replace(/\/mod$/, '');
  return rel.split('/').join('::');
}

/** Expand `a::{b, c::{d, e}}` into ["a::b", "a::c::d", "a::c::e"]. */
function expandUse(tree) {
  const s = tree.replace(/\s+as\s+\w+/g, '').replace(/\s+/g, '');
  const open = s.indexOf('{');
  if (open < 0) return [s];
  let depth = 0;
  let close = -1;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) {
      close = i;
      break;
    }
  }
  if (close < 0) return [s.slice(0, open)];
  const prefix = s.slice(0, open);
  const parts = [];
  let start = open + 1;
  depth = 0;
  for (let i = open + 1; i < close; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
    else if (s[i] === ',' && depth === 0) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(s.slice(start, close));
  return parts
    .filter(Boolean)
    .flatMap((part) => (part === 'self' ? [prefix.replace(/::$/, '')] : expandUse(prefix + part)));
}

function resolveCratePath(segments, moduleMap, crateSrc) {
  for (let n = segments.length; n > 0; n--) {
    const hit = moduleMap.get(`${crateSrc}|${segments.slice(0, n).join('::')}`);
    if (hit) return hit;
  }
  return null;
}

// ---------------------------------------------------------------- build

/**
 * Build the in-memory graph. Pure function of the working tree; no writes.
 * Returns { nodes, edges, commands, missing, orphans, invalid }.
 */
export function buildGraph() {
  const files = listFiles();
  const fileSet = new Set(files);
  const purposes = loadPurposes();
  const { exact, groups } = indexPurposes(purposes);

  // Map every file to a node id: itself, or the "dir/**" group that covers it.
  const nodeOf = new Map();
  const nodes = new Map();
  const missing = [];
  for (const f of files) {
    if (exact.has(f)) {
      nodeOf.set(f, f);
      nodes.set(f, newNode(f, 'file', exact.get(f)));
      continue;
    }
    const g = groups.find((x) => f.startsWith(x.prefix));
    if (g) {
      nodeOf.set(f, g.key);
      if (!nodes.has(g.key)) nodes.set(g.key, newNode(g.key, 'group', g.purpose));
      nodes.get(g.key).fileCount++;
      continue;
    }
    nodeOf.set(f, f);
    nodes.set(f, newNode(f, 'file', null));
    missing.push(f);
  }

  const orphans = Object.keys(purposes)
    .filter((k) => (k.endsWith('/**') ? !nodes.has(k) : !fileSet.has(k)))
    .sort(cmp);
  const invalid = Object.entries(purposes)
    .filter(([, v]) => typeof v !== 'string' || !v.trim() || /\n/.test(v))
    .map(([k]) => k)
    .sort(cmp);

  // Parse only files that are their own node (vendored groups are opaque).
  const parsed = files.filter((f) => nodeOf.get(f) === f && f !== GRAPH_FILE && f !== MAP_FILE);

  // Rust module index: "<crateSrc>|a::b" -> file.
  const moduleMap = new Map();
  for (const f of parsed.filter((x) => x.endsWith('.rs'))) {
    const crateSrc = crateSrcOf(f, fileSet);
    if (crateSrc && f.startsWith(`${crateSrc}/`)) {
      moduleMap.set(`${crateSrc}|${rustModulePath(f, crateSrc)}`, f);
    }
  }

  const edges = [];
  const commandDefs = new Map(); // name -> [file]
  const registrations = []; // { file, name, path }
  const invokes = []; // { file, name }

  for (const f of parsed) {
    if (JS_EXT.test(f)) {
      const src = stripJsComments(readText(f));
      for (const spec of jsSpecifiers(src)) {
        const target = resolveJs(f, spec, fileSet);
        if (target === null) nodes.get(f).externals.push(spec);
        else edges.push({ from: f, to: nodeOf.get(target) ?? target, kind: 'import' });
      }
      for (const name of jsInvokes(src)) invokes.push({ file: f, name });
    } else if (f.endsWith('.rs')) {
      const src = stripRustComments(readText(f));
      const crateSrc = crateSrcOf(f, fileSet);
      const base = path.posix.basename(f);
      const modDir = ['lib.rs', 'main.rs', 'mod.rs'].includes(base)
        ? path.posix.dirname(f)
        : f.replace(/\.rs$/, '');
      const modRe = /^\s*(?:#\[[^\]]*\]\s*)*(?:pub(?:\([^)]*\))?\s+)?mod\s+([A-Za-z_]\w*)\s*;/gm;
      for (const m of src.matchAll(modRe)) {
        const cands = [`${modDir}/${m[1]}.rs`, `${modDir}/${m[1]}/mod.rs`];
        const to = cands.find((c) => fileSet.has(c)) ?? `${cands[0]} (unresolved)`;
        edges.push({ from: f, to: nodeOf.get(to) ?? to, kind: 'mod' });
      }
      if (crateSrc) {
        const paths = [];
        for (const m of src.matchAll(/\buse\s+crate::([^;]+);/g)) paths.push(...expandUse(m[1]));
        for (const m of src.matchAll(/\bcrate::((?:[A-Za-z_]\w*::)*[A-Za-z_]\w*)/g))
          paths.push(m[1]);
        for (const p of uniqSorted(paths)) {
          const to = resolveCratePath(p.split('::').filter(Boolean), moduleMap, crateSrc);
          if (to && to !== f) edges.push({ from: f, to, kind: 'use' });
        }
      }
      const defRe =
        /#\[\s*tauri::command\b[^\]]*\]\s*(?:#\[[^\]]*\]\s*)*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)/g;
      for (const m of src.matchAll(defRe)) {
        if (!commandDefs.has(m[1])) commandDefs.set(m[1], []);
        commandDefs.get(m[1]).push(f);
      }
      for (const m of src.matchAll(/generate_handler!\s*\[([\s\S]*?)\]/g)) {
        for (const item of m[1]
          .split(',')
          .map((s) => s.replace(/\s+/g, ''))
          .filter(Boolean)) {
          registrations.push({ file: f, name: item.split('::').pop(), path: item, crateSrc });
        }
      }
    }
  }

  // Tauri command table and the edges that tie UI code to Rust.
  const commands = new Map();
  const cmd = (name) => {
    if (!commands.has(name)) {
      commands.set(name, { name, definedIn: [], registeredIn: [], invokedFrom: [] });
    }
    return commands.get(name);
  };
  for (const [name, defFiles] of commandDefs) {
    cmd(name).definedIn.push(...defFiles);
    for (const d of defFiles) nodes.get(d).commandsDefined.push(name);
  }
  for (const r of registrations) {
    cmd(r.name).registeredIn.push(r.file);
    nodes.get(r.file).commandsRegistered.push(r.name);
    const segs = r.path.split('::');
    const viaPath =
      segs.length > 1 && r.crateSrc
        ? resolveCratePath(segs.slice(0, -1), moduleMap, r.crateSrc)
        : null;
    for (const to of viaPath ? [viaPath] : (commandDefs.get(r.name) ?? [])) {
      if (to !== r.file) edges.push({ from: r.file, to, kind: 'registers' });
    }
  }
  for (const i of invokes) {
    cmd(i.name).invokedFrom.push(i.file);
    nodes.get(i.file).commandsInvoked.push(i.name);
    for (const to of commandDefs.get(i.name) ?? [])
      edges.push({ from: i.file, to, kind: 'invoke' });
  }

  // Dedupe and sort edges; fill per-node adjacency.
  const edgeKey = (e) => `${e.from}\0${e.to}\0${e.kind}`;
  const uniqueEdges = [
    ...new Map(edges.filter((e) => e.from !== e.to).map((e) => [edgeKey(e), e])).values(),
  ].sort((a, b) => cmp(a.from, b.from) || cmp(a.to, b.to) || cmp(a.kind, b.kind));
  for (const e of uniqueEdges) {
    nodes.get(e.from)?.imports.push(e.to);
    nodes.get(e.to)?.importedBy.push(e.from);
  }

  const nodeList = [...nodes.values()]
    .map((n) => ({
      ...n,
      imports: uniqSorted(n.imports),
      importedBy: uniqSorted(n.importedBy),
      externals: uniqSorted(n.externals),
      commandsDefined: uniqSorted(n.commandsDefined),
      commandsRegistered: uniqSorted(n.commandsRegistered),
      commandsInvoked: uniqSorted(n.commandsInvoked),
    }))
    .sort((a, b) => cmp(a.path, b.path));
  const commandList = [...commands.values()]
    .map((c) => ({
      name: c.name,
      definedIn: uniqSorted(c.definedIn),
      registeredIn: uniqSorted(c.registeredIn),
      invokedFrom: uniqSorted(c.invokedFrom),
    }))
    .sort((a, b) => cmp(a.name, b.name));

  return { nodes: nodeList, edges: uniqueEdges, commands: commandList, missing, orphans, invalid };
}

function newNode(p, kind, purpose) {
  return {
    path: p,
    kind,
    layer: layerOf(kind === 'group' ? p.slice(0, -2) : p),
    purpose,
    fileCount: kind === 'group' ? 0 : 1,
    imports: [],
    importedBy: [],
    externals: [],
    commandsDefined: [],
    commandsRegistered: [],
    commandsInvoked: [],
  };
}

// ---------------------------------------------------------------- render

export function renderGraphJson(g) {
  const nodes = g.nodes.map((n) => {
    const out = { path: n.path, kind: n.kind, layer: n.layer, purpose: n.purpose };
    if (n.kind === 'group') out.fileCount = n.fileCount;
    for (const k of ['externals', 'commandsDefined', 'commandsRegistered', 'commandsInvoked']) {
      if (n[k].length) out[k] = n[k];
    }
    return out;
  });
  const doc = {
    schema: 1,
    generatedBy: 'tools/repo_graph/build.mjs',
    nodes,
    edges: g.edges,
    commands: g.commands,
  };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

function renderTree(nodes) {
  // Nested object: dir -> children; leaves are null; groups render as "name/** (N files)".
  const root = {};
  for (const n of nodes) {
    const isGroup = n.kind === 'group';
    const parts = (isGroup ? n.path.slice(0, -3) : n.path).split('/');
    let cur = root;
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      const key = last
        ? isGroup
          ? `${part}/** (${n.fileCount} files, vendored)`
          : part
        : `${part}/`;
      if (last) cur[key] = null;
      else cur = cur[key] ??= {};
    });
  }
  const lines = ['.'];
  const walk = (obj, prefix) => {
    const keys = Object.keys(obj).sort((a, b) => {
      const ad = obj[a] !== null;
      const bd = obj[b] !== null;
      return ad === bd ? cmp(a, b) : ad ? -1 : 1; // directories first
    });
    keys.forEach((k, i) => {
      const last = i === keys.length - 1;
      lines.push(`${prefix}${last ? '└── ' : '├── '}${k}`);
      if (obj[k]) walk(obj[k], prefix + (last ? '    ' : '│   '));
    });
  };
  walk(root, '');
  return lines.join('\n');
}

function renderMermaid(g) {
  const shown = new Set([...FLOW_LAYERS, ...EXTRA_LAYERS].map(([id]) => id));
  const members = g.nodes.filter((n) => shown.has(n.layer));
  const ids = new Map(members.map((n, i) => [n.path, `n${i}`]));
  const out = ['flowchart LR'];
  const block = (id, label, required) => {
    const inLayer = members.filter((n) => n.layer === id);
    if (!inLayer.length && !required) return;
    out.push(`  subgraph L_${id}["${label}"]`);
    out.push('    direction TB');
    if (!inLayer.length) out.push(`    ${id}_empty["(none yet)"]`);
    for (const n of inLayer) out.push(`    ${ids.get(n.path)}["${n.path}"]`);
    out.push('  end');
  };
  for (const [id, label] of FLOW_LAYERS) block(id, label, true);
  for (const [id, label] of EXTRA_LAYERS) block(id, label, false);
  for (let i = 0; i + 1 < FLOW_LAYERS.length; i++) {
    out.push(`  L_${FLOW_LAYERS[i][0]} -.-> L_${FLOW_LAYERS[i + 1][0]}`);
  }
  for (const e of g.edges) {
    if (ids.has(e.from) && ids.has(e.to)) {
      out.push(`  ${ids.get(e.from)} -->|${e.kind}| ${ids.get(e.to)}`);
    }
  }
  return out.join('\n');
}

const cell = (s) => String(s).replace(/\|/g, '\\|');
const pathList = (xs) => (xs.length ? xs.map((x) => `\`${x}\``).join(', ') : '—');

export function renderRepoMap(g) {
  const fileTotal = g.nodes.reduce((sum, n) => sum + n.fileCount, 0);
  const out = [
    '# Repository map',
    '',
    '<!-- Generated by `npm run graph` (tools/repo_graph/build.mjs). Do not edit by hand. -->',
    '',
    `${fileTotal} files in ${g.nodes.length} nodes, ${g.edges.length} edges, ${g.commands.length} Tauri commands.`,
    'Purposes live in `docs/repo-graph/purposes.json`; `npm run graph:check` fails when this file is stale.',
    '',
    '## Directory tree',
    '',
    '```text',
    renderTree(g.nodes),
    '```',
    '',
    '## Layers',
    '',
    'Dashed arrows show the intended call direction; solid arrows are extracted edges.',
    '',
    '```mermaid',
    renderMermaid(g),
    '```',
    '',
    '## Tauri commands',
    '',
  ];
  if (g.commands.length) {
    out.push('| Command | Defined in | Registered in | Invoked from |', '|---|---|---|---|');
    for (const c of g.commands) {
      out.push(
        `| \`${c.name}\` | ${pathList(c.definedIn)} | ${pathList(c.registeredIn)} | ${pathList(c.invokedFrom)} |`,
      );
    }
  } else {
    out.push('None yet.');
  }
  out.push(
    '',
    '## Inventory',
    '',
    '| Path | Layer | Purpose | Imports | Imported by |',
    '|---|---|---|---|---|',
  );
  for (const n of g.nodes) {
    const label = n.kind === 'group' ? `\`${n.path}\` (${n.fileCount} files)` : `\`${n.path}\``;
    out.push(
      `| ${label} | ${n.layer} | ${cell(n.purpose ?? 'MISSING PURPOSE')} | ${pathList(n.imports)} | ${pathList(n.importedBy)} |`,
    );
  }
  return `${out.join('\n')}\n`;
}

export function renderOutputs(g) {
  return { [GRAPH_FILE]: renderGraphJson(g), [MAP_FILE]: renderRepoMap(g) };
}

export function writeOutputs(outputs) {
  mkdirSync(abs(OUT_DIR), { recursive: true });
  for (const [rel, text] of Object.entries(outputs)) writeFileSync(abs(rel), text);
}

export function readIfExists(rel) {
  return existsSync(abs(rel)) ? readFileSync(abs(rel), 'utf8') : null;
}
