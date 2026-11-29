// Measures the built app's window for docs/BENCHMARKS.md (C7.3). Plain Node, no dependencies.
// Starts the given exe with WebView2 remote debugging on 127.0.0.1 (measurement runs only, D4),
// reads the page over the DevTools Protocol, and sums CPU time and working set over the app's
// whole process tree (portsleuth.exe and its WebView2 children) with fixed PowerShell commands.
//
//   node scripts/bench-window.mjs launch <exe> [runs]      process start → first table row
//   node scripts/bench-window.mjs idle <exe> [seconds]     CPU with auto-refresh off
//   node scripts/bench-window.mjs memory <exe> [seconds]   working set and JS heap, auto-refresh on
//
// Each run closes the app it started (taskkill on that PID's tree only).
import { execFileSync, spawn } from 'node:child_process';
import os from 'node:os';

const PORT = 9225;
const [mode, exe, arg] = process.argv.slice(2);
if (!['launch', 'idle', 'memory'].includes(mode) || !exe) {
  console.error('usage: bench-window.mjs launch|idle|memory <exe> [runs|seconds]');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function start() {
  const child = spawn(exe, [], {
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT} --remote-debugging-address=127.0.0.1`,
    },
    stdio: 'ignore',
  });
  return { child, t0: performance.now() };
}

function stop(pid) {
  try {
    execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
  } catch {
    // Already gone.
  }
}

async function page() {
  for (;;) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const target = list.find((t) => t.type === 'page');
      if (target) return target.webSocketDebuggerUrl;
    } catch {
      // Not listening yet.
    }
    await sleep(10);
  }
}

async function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) (pending.get(m.id)(m.result), pending.delete(m.id));
  };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) =>
    new Promise((r) => {
      const n = ++id;
      pending.set(n, r);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))
      ?.result?.value;
  return { ws, send, evaluate };
}

const ROWS = "document.querySelectorAll('[role=grid] [role=row][aria-label]').length";

async function firstRows(evaluate) {
  for (;;) {
    if ((await evaluate(ROWS)) > 0) return;
    await sleep(5);
  }
}

/** CPU seconds and working-set bytes summed over the process tree under `pid`. */
function tree(pid) {
  const script = `
$all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
$ids = @(${pid}); $added = $true
while ($added) { $added = $false
  foreach ($p in $all) { if ($ids -contains $p.ParentProcessId -and -not ($ids -contains $p.ProcessId)) { $ids += $p.ProcessId; $added = $true } } }
$procs = Get-Process -Id $ids -ErrorAction SilentlyContinue
'{0} {1} {2}' -f @($procs).Count,($procs | ForEach-Object { $_.TotalProcessorTime.TotalSeconds } | Measure-Object -Sum).Sum, ($procs | Measure-Object WorkingSet64 -Sum).Sum`;
  const [count, cpu, ws] = execFileSync('powershell', ['-NoProfile', '-Command', script])
    .toString()
    .trim()
    .split(/\s+/)
    .map(Number);
  return { count, cpu, ws };
}

const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);

if (mode === 'launch') {
  const runs = Number(arg ?? 10);
  const times = [];
  for (let i = 0; i < runs; i++) {
    const { child, t0 } = start();
    const { ws, evaluate } = await connect(await page());
    await firstRows(evaluate);
    times.push(performance.now() - t0);
    ws.close();
    stop(child.pid);
    await sleep(1500);
    console.log(`run ${i + 1}: ${times[i].toFixed(0)} ms`);
  }
  const sorted = [...times].sort((a, b) => a - b);
  console.log(
    `launch → first rows, ${runs} runs: min ${sorted[0].toFixed(0)} ms, median ${sorted[Math.floor(runs / 2)].toFixed(0)} ms, max ${sorted[runs - 1].toFixed(0)} ms`,
  );
} else {
  const seconds = Number(arg ?? (mode === 'idle' ? 60 : 120));
  const { child } = start();
  const { ws, send, evaluate } = await connect(await page());
  await firstRows(evaluate);
  await sleep(10_000); // let start-up work settle
  if (mode === 'memory') {
    await evaluate("document.querySelector('[role=switch]').click()");
    const on = await evaluate(
      "document.querySelector('[role=switch]').getAttribute('aria-checked')",
    );
    console.log(`auto-refresh on: ${on}`);
  }
  await send('Performance.enable');
  const heap = async () =>
    (await send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize').value;
  const first = tree(child.pid);
  const t0 = performance.now();
  console.log(
    `start: ${first.count} processes, working set ${mb(first.ws)} MB, JS heap ${mb(await heap())} MB`,
  );
  if (mode === 'memory') {
    for (let s = 10; s <= seconds; s += 10) {
      await sleep(10_000);
      const now = tree(child.pid);
      console.log(`${s} s: working set ${mb(now.ws)} MB, JS heap ${mb(await heap())} MB`);
    }
  } else {
    await sleep(seconds * 1000);
  }
  const last = tree(child.pid);
  const elapsed = (performance.now() - t0) / 1000;
  const cpu = ((last.cpu - first.cpu) / elapsed / os.cpus().length) * 100;
  console.log(
    `${mode}: ${elapsed.toFixed(0)} s, CPU ${(last.cpu - first.cpu).toFixed(2)} s = ${cpu.toFixed(2)} % of ${os.cpus().length} cores (${(cpu * os.cpus().length).toFixed(2)} % of one core); working set ${mb(first.ws)} → ${mb(last.ws)} MB`,
  );
  ws.close();
  stop(child.pid);
}
