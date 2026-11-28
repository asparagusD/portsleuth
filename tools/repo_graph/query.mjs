#!/usr/bin/env node
// Describe one file: purpose, direct imports, direct and transitive
// dependents, and the Tauri commands it defines, registers or calls.
// Usage: npm run graph:query -- <path>
import { buildGraph, normalizePath, cmp } from './lib.mjs';

const arg = process.argv[2];
if (!arg) {
  console.error('usage: npm run graph:query -- <path>');
  process.exit(2);
}

const g = buildGraph();
const target = normalizePath(arg);
const node =
  g.nodes.find((n) => n.path === target) ??
  g.nodes.find((n) => n.kind === 'group' && target.startsWith(n.path.slice(0, -2)));
if (!node) {
  console.error(
    `graph:query: ${target} is not in the repo graph (untracked-and-ignored, or missing)`,
  );
  process.exit(2);
}

// Transitive dependents: everything that reaches this node through any edge.
const reverse = new Map();
for (const e of g.edges) {
  if (!reverse.has(e.to)) reverse.set(e.to, []);
  reverse.get(e.to).push(e.from);
}
const seen = new Set();
const queue = [node.path];
while (queue.length) {
  for (const from of reverse.get(queue.shift()) ?? []) {
    if (!seen.has(from) && from !== node.path) {
      seen.add(from);
      queue.push(from);
    }
  }
}
const transitive = [...seen].sort(cmp);

const list = (xs) => (xs.length ? xs.map((x) => `\n    ${x}`).join('') : ' (none)');
const label =
  node.kind === 'group'
    ? `${node.path} (vendored group, ${node.fileCount} files; contains ${target})`
    : node.path;
console.log(label);
console.log(`  layer:     ${node.layer}`);
console.log(`  purpose:   ${node.purpose ?? 'MISSING (add it to docs/repo-graph/purposes.json)'}`);
console.log(`  imports:${list(node.imports)}`);
console.log(`  external packages:${list(node.externals)}`);
console.log(`  imported by (direct):${list(node.importedBy)}`);
console.log(`  dependents (transitive, ${transitive.length}):${list(transitive)}`);
console.log(`  tauri commands defined:${list(node.commandsDefined)}`);
console.log(`  tauri commands registered:${list(node.commandsRegistered)}`);
console.log(`  tauri commands invoked:${list(node.commandsInvoked)}`);
