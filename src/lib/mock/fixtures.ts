// Scan fixtures for the browser mock (npm run dev). Synthetic data in the SPEC §7 shape; the
// MOCKHOST user and the -mock version make mock data easy to spot and to grep for in builds.
import type {
  ListeningSocket,
  ProcessDetails,
  ProcessIdentity,
  ScanResult,
  TerminationTier,
} from '../types';

export type FixtureName = 'default' | 'empty' | 'error' | 'large' | 'flaky' | 'edge';

export const MOCK_USER = 'MOCKHOST\\dev';
const SCANNED_AT = '2026-11-28T12:00:00Z';
const LIMITED_WARNING_2 =
  'Some process details were unavailable for 2 processes, usually because Windows restricts ' +
  'access to system and elevated processes. PortSleuth runs without administrator rights and ' +
  'does not ask for them.';

/** Same rule as ProcessIdentity::from_parts in Rust: all three parts, or null. */
function identityOf(
  s: Pick<ListeningSocket, 'pid' | 'startTime' | 'executablePath'>,
): ProcessIdentity | null {
  if (s.pid === null || s.startTime === null || s.executablePath === null) return null;
  return { pid: s.pid, startTime: s.startTime, exePath: s.executablePath };
}

function socket(
  fields: Partial<Omit<ListeningSocket, 'processIdentity'>> &
    Pick<ListeningSocket, 'localAddress' | 'port'>,
): ListeningSocket {
  const base = {
    protocol: 'TCP',
    state: 'LISTENING',
    pid: null,
    processName: null,
    executablePath: null,
    user: null,
    parentPid: null,
    startTime: null,
    metadataStatus: 'unknown',
    ...fields,
  } as const;
  return { ...base, processIdentity: identityOf(base) };
}

const node = {
  pid: 18452,
  processName: 'node.exe',
  executablePath: 'C:\\Program Files\\nodejs\\node.exe',
  user: MOCK_USER,
  parentPid: 9120,
  startTime: '2026-11-28T09:14:03Z',
  metadataStatus: 'available',
} as const;

const DEFAULT_SOCKETS: ListeningSocket[] = [
  // One process on IPv4 and IPv6 for the same port: one binding group, two sockets.
  socket({ ...node, localAddress: '0.0.0.0', port: 3000 }),
  socket({ ...node, localAddress: '::', port: 3000 }),
  // Loopback-only dev server.
  socket({
    localAddress: '127.0.0.1',
    port: 5173,
    pid: 21036,
    processName: 'node.exe',
    executablePath: 'C:\\Program Files\\nodejs\\node.exe',
    user: MOCK_USER,
    parentPid: 9120,
    startTime: '2026-11-28T10:02:41Z',
    metadataStatus: 'available',
  }),
  socket({
    localAddress: '0.0.0.0',
    port: 8080,
    pid: 14388,
    processName: 'java.exe',
    executablePath: 'C:\\Program Files\\Eclipse Adoptium\\jdk-21\\bin\\java.exe',
    user: MOCK_USER,
    parentPid: 9120,
    startTime: '2026-11-28T08:47:19Z',
    metadataStatus: 'available',
  }),
  // PID known, but Windows refused every metadata read.
  socket({ localAddress: '0.0.0.0', port: 5432, pid: 3120, metadataStatus: 'permission_denied' }),
  // The OS reported no owning PID at all.
  socket({ localAddress: '::1', port: 9229, metadataStatus: 'unknown' }),
  // The System process: a name but no executable path.
  socket({
    localAddress: '0.0.0.0',
    port: 445,
    pid: 4,
    processName: 'System',
    user: 'NT AUTHORITY\\SYSTEM',
    parentPid: 0,
    startTime: '2026-11-28T07:58:00Z',
    metadataStatus: 'partial',
  }),
];

/** 250 sockets with unique (port, address) pairs, for performance work. */
function largeSockets(): ListeningSocket[] {
  const names = ['node.exe', 'python.exe', 'java.exe', 'dotnet.exe', 'postgres.exe'];
  // 250 rows (C7.3 filter budget): each process on 0.0.0.0 and :: for one port.
  return Array.from({ length: 500 }, (_, i) => {
    const name = names[i % names.length] ?? 'node.exe';
    return socket({
      localAddress: i % 2 === 0 ? '0.0.0.0' : '::',
      port: 20000 + Math.floor(i / 2),
      pid: 30000 + Math.floor(i / 2),
      processName: name,
      executablePath: `C:\\Program Files\\Mock\\${name}`,
      user: MOCK_USER,
      parentPid: 9120,
      startTime: SCANNED_AT,
      metadataStatus: 'available',
    });
  });
}

/** Longest real-world values PortSleuth can be handed, for the harden pass (C7.1). */
const EDGE_NAME = 'Ferrisbridge.Synchronization.ServiceHost.BackgroundWorker.exe';
const EDGE_PATH =
  'C:\\Users\\a.very.long.account.name.for.overflow.testing\\AppData\\Local\\Programs\\' +
  'Ferrisbridge Synchronization Suite (Preview Channel)\\runtime\\x64\\services\\' +
  'background-workers\\' +
  EDGE_NAME;
const EDGE_ADDRESSES = [
  '0.0.0.0',
  '::',
  '127.0.0.1',
  '::1',
  '192.168.178.42',
  'fe80::a4c3:1bff:fe2e:9d17',
  '2001:db8:85a3::8a2e:370:7334',
];

function edgeSockets(): ListeningSocket[] {
  const long = {
    pid: 4_294_967_292,
    processName: EDGE_NAME,
    executablePath: EDGE_PATH,
    user: 'MOCKHOST\\a.very.long.account.name.for.overflow.testing',
    parentPid: 4_294_967_288,
    startTime: SCANNED_AT,
    metadataStatus: 'available',
  } as const;
  return [
    ...EDGE_ADDRESSES.map((localAddress) => socket({ ...long, localAddress, port: 65535 })),
    socket({
      localAddress: '0.0.0.0',
      port: 1,
      pid: 7772,
      processName: 'Überwachungsdienst-監視.exe',
      executablePath: 'D:\\Werkzeuge\\Überwachung\\Überwachungsdienst-監視.exe',
      user: 'MOCKHOST\\Jürgen.Weiß',
      parentPid: 7004,
      startTime: SCANNED_AT,
      metadataStatus: 'available',
    }),
    // Every field unreadable but the PID: denied for the path, user and start time.
    socket({ localAddress: '::', port: 49152, pid: 3120, metadataStatus: 'permission_denied' }),
  ];
}

/** The scan result for a fixture; `error` has no result (the mock rejects instead). */
export function scanFixture(name: Exclude<FixtureName, 'error' | 'flaky'>): ScanResult {
  const sockets =
    name === 'empty'
      ? []
      : name === 'large'
        ? largeSockets()
        : name === 'edge'
          ? edgeSockets()
          : DEFAULT_SOCKETS;
  // The default fixture has two processes with limited metadata (PID 3120 denied, PID 4 partial),
  // so it carries the backend's warning for them, word for word (scan.rs limited_warning). The
  // edge fixture repeats it, as the longest warning the backend sends.
  const warnings = name === 'default' || name === 'edge' ? [LIMITED_WARNING_2] : [];
  return { sockets, scannedAt: SCANNED_AT, platform: 'windows', warnings, durationMs: 12 };
}

// Same wording as details.rs, so the mock panel reads like the real one.
const DENIED =
  'Windows denied access because the process runs under another account or with higher ' +
  'privileges than PortSleuth. PortSleuth does not request administrator rights.';
const NOT_REPORTED = 'Windows did not report it for this process.';
const KERNEL_NO_FILE = 'PID 4 is the Windows kernel, which has no executable file.';

/** Mirrors details.rs `limitations`: one line per missing field, in panel order. */
function mockLimitations(s: ListeningSocket): string[] {
  const denied = s.metadataStatus === 'permission_denied';
  const fields: [string, unknown, boolean][] = [
    ['Process name', s.processName, false],
    ['Executable path', s.executablePath, true],
    ['User', s.user, true],
    ['Parent PID', s.parentPid, false],
    ['Start time', s.startTime, true],
  ];
  return fields
    .filter(([, value]) => value === null)
    .map(([field, , needsHandle]) => {
      const reason =
        s.pid === 4 && field === 'Executable path'
          ? KERNEL_NO_FILE
          : needsHandle && denied
            ? DENIED
            : NOT_REPORTED;
      return `${field} unavailable: ${reason}`;
    });
}

/** Details for a PID in a fixture's scan, or null when no socket has that PID. */
export function detailsFixture(
  name: Exclude<FixtureName, 'error' | 'flaky'>,
  pid: number,
): ProcessDetails | null {
  const s = scanFixture(name).sockets.find((socket) => socket.pid === pid);
  if (!s) return null;
  const { processName, executablePath, user, parentPid, startTime } = s;
  const { metadataStatus, processIdentity } = s;
  const fields = { processName, executablePath, user, parentPid, startTime };
  const limitations = mockLimitations(s);
  return { pid, ...fields, metadataStatus, processIdentity, limitations, termination: tier(s) };
}

/**
 * The guard's tier as Rust would report it for a fixture process, from the scan's own fields
 * (the mock has no privilege levels or parent chains). ?tier= forces one, to see each hint.
 */
function tier(s: ListeningSocket): TerminationTier {
  const forced = new URLSearchParams(globalThis.location?.search ?? '').get('tier');
  if (forced && TIERS.includes(forced as TerminationTier)) return forced as TerminationTier;
  if (s.pid === 0 || s.pid === 4) return 'protected';
  if (s.processIdentity === null) return 'unverifiable';
  const account = (s.user ?? '').split('\\').pop()!.toLowerCase();
  const service = ['system', 'local service', 'network service'].includes(account);
  return service || /^[a-z]:\\windows\\/i.test(s.executablePath ?? '') ? 'caution' : 'allowed';
}

const TIERS: TerminationTier[] = [
  'allowed',
  'caution',
  'protected',
  'portsleuth_process',
  'more_privileged',
  'privilege_unknown',
  'unverifiable',
];
