#!/usr/bin/env node
// Regenerate docs/repo-graph/graph.json and docs/repo-graph/REPO_MAP.md.
// Usage: npm run graph
import { buildGraph, renderOutputs, writeOutputs, GRAPH_FILE, MAP_FILE } from './lib.mjs';

const g = buildGraph();
writeOutputs(renderOutputs(g));

const files = g.nodes.reduce((sum, n) => sum + n.fileCount, 0);
console.log(
  `graph: wrote ${GRAPH_FILE} and ${MAP_FILE} (${files} files, ${g.nodes.length} nodes, ` +
    `${g.edges.length} edges, ${g.commands.length} Tauri commands)`,
);
if (g.missing.length) {
  console.warn(
    `graph: ${g.missing.length} file(s) without a purpose (run graph:check for the list)`,
  );
}
