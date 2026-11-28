// Fails if the browser mock (src/lib/mock) or the dev token preview (src/dev) ends up in a
// production build. Builds the frontend
// into a temporary folder and searches every emitted file for strings that only the mock has.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Each marker appears only in dev-only code: the mock ping version, the fixture user, the
// fixture switch and the module names in src/lib/mock, and the token preview's switch value
// and module name in src/dev.
const MARKERS = [
  '0.1.0-mock',
  'MOCKHOST',
  '?fixture=',
  'mock/backend',
  'mock/fixtures',
  'token-preview',
  'TokenPreview',
];

const outDir = mkdtempSync(path.join(tmpdir(), 'portsleuth-nomock-'));
try {
  execFileSync(
    process.execPath,
    [
      path.join(ROOT, 'node_modules/vite/bin/vite.js'),
      'build',
      '--outDir',
      outDir,
      '--emptyOutDir',
      '--logLevel',
      'warn',
    ],
    { cwd: ROOT, stdio: 'inherit' },
  );
  const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name));
  const hits = [];
  for (const file of files) {
    const text = readFileSync(file, 'latin1');
    for (const marker of MARKERS) {
      if (text.includes(marker)) hits.push(`${path.relative(outDir, file)}: ${marker}`);
    }
  }
  if (hits.length) {
    console.error(
      `check:no-mock FAILED: mock code is in the production build\n  ${hits.join('\n  ')}`,
    );
    process.exitCode = 1;
  } else {
    console.log(`check:no-mock OK: ${files.length} build files, no mock markers`);
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
