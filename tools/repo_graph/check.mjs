#!/usr/bin/env node
// Drift check: regenerate the graph in memory and fail (exit 1) when
// graph.json or REPO_MAP.md differ from disk, a file has no purpose,
// a purpose key matches nothing, or a purpose is not a single line.
// Usage: npm run graph:check
import { buildGraph, renderOutputs, readIfExists } from './lib.mjs';

const g = buildGraph();
const problems = [];

for (const f of g.missing) problems.push(`missing purpose: ${f}`);
for (const k of g.orphans) problems.push(`purpose for nothing (remove or fix key): ${k}`);
for (const k of g.invalid) problems.push(`purpose must be one non-empty line: ${k}`);

let stale = 0;
for (const [rel, expected] of Object.entries(renderOutputs(g))) {
  const actual = readIfExists(rel);
  if (actual === null) {
    problems.push(`stale output (missing on disk): ${rel}`);
    stale++;
  } else if (actual !== expected) {
    const why = actual.includes('\r') ? 'CRLF line endings' : 'content differs';
    problems.push(`stale output (${why}): ${rel}`);
    stale++;
  }
}

for (const p of problems) console.log(`  ${p}`);
const files = g.nodes.reduce((sum, n) => sum + n.fileCount, 0);
if (problems.length) {
  console.log(
    `graph:check FAILED: ${g.missing.length} missing purpose, ${g.orphans.length + g.invalid.length} bad purpose key, ` +
      `${stale} stale output (fix purposes.json, then npm run graph)`,
  );
  process.exit(1);
}
console.log(
  `graph:check OK: ${files} files, ${g.nodes.length} nodes, ${g.edges.length} edges, outputs current`,
);
