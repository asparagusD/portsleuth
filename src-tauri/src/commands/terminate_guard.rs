//! The termination guard (docs/SPEC.md §5.5, CLAUDE.md constraint 3): a pure decision made
//! from what the OS reports about the process right now and the identity captured at scan
//! time. No OS calls happen here; the caller reads the process and acts on the answer.

use crate::models::{ProcessIdentity, TerminationTier};

/// The process as read right before terminating. `None` fields could not be read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProcessSnapshot {
    pub pid: u32,
    /// RFC 3339 UTC, to the second, in the same form as `ProcessIdentity::start_time`.
    pub start_time: Option<String>,
    pub exe_path: Option<String>,
    /// Parent, grandparent, ... as `ancestors_of` reads them; PortSleuth among them means
    /// PortSleuth started this process (its WebView2 child, for example).
    pub ancestors: Vec<u32>,
    /// Whether the process runs at a higher Windows integrity level than PortSleuth (for
    /// example elevated while PortSleuth is not); None when the two could not be compared.
    pub more_privileged: Option<bool>,
}

/// How far up `ancestors_of` walks; real process trees are far shallower.
pub const MAX_ANCESTORS: usize = 32;

/// The chain of parents above `pid`, nearest first. `lookup` gives a PID's parent PID and start
/// time (seconds). A parent counts only if it started no later than its child: Windows keeps a
/// child's parent PID after the parent exits, and that PID may since name another process. The
/// walk also stops at a missing parent, a loop, or `MAX_ANCESTORS`.
pub fn ancestors_of(pid: u32, lookup: &impl Fn(u32) -> Option<(Option<u32>, u64)>) -> Vec<u32> {
    let mut chain = Vec::new();
    let Some((mut parent, mut child_start)) = lookup(pid) else {
        return chain;
    };
    while let Some(ppid) = parent {
        if chain.len() >= MAX_ANCESTORS || ppid == pid || chain.contains(&ppid) {
            break;
        }
        let Some((next, start)) = lookup(ppid) else {
            break;
        };
        if start > child_start {
            break;
        }
        chain.push(ppid);
        parent = next;
        child_start = start;
    }
    chain
}

/// Why a termination is refused.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DenyReason {
    /// No process with this PID is running any more.
    AlreadyExited,
    /// The PID is PortSleuth's own, or PortSleuth started the process (it is an ancestor).
    SelfProtection,
    /// PID 0 (System Idle Process) or PID 4 (System).
    SystemProcess,
    /// A critical Windows process: one of `CRITICAL_NAMES` running from System32.
    CriticalProcess,
    /// The start time or path differs from the scan, or can no longer be read.
    IdentityChanged,
    /// The process runs with higher privileges than PortSleuth (C6.G, user decision).
    MorePrivileged,
    /// PortSleuth could not compare the process's privileges with its own.
    PrivilegeUnknown,
}

/// Critical Windows processes (CLAUDE.md constraint 3), refused when they run from System32.
pub const CRITICAL_NAMES: [&str; 6] = [
    "csrss.exe",
    "wininit.exe",
    "winlogon.exe",
    "services.exe",
    "lsass.exe",
    "smss.exe",
];

/// Decides whether the process may be terminated. Checks run strongest first: PID 0/4 and
/// PortSleuth itself (even if the process can't be read), then a gone process, then a process
/// PortSleuth started, then a critical process by its current path, then the identity, then a
/// process more privileged than PortSleuth. Anything that can't be confirmed is refused.
pub fn check_termination_allowed(
    current: Option<ProcessSnapshot>,
    expected: &ProcessIdentity,
    self_pid: u32,
) -> Result<(), DenyReason> {
    let pids = || std::iter::once(expected.pid).chain(current.as_ref().map(|c| c.pid));
    if pids().any(|pid| pid == 0 || pid == 4) {
        return Err(DenyReason::SystemProcess);
    }
    if pids().any(|pid| pid == self_pid) {
        return Err(DenyReason::SelfProtection);
    }
    let current = current.ok_or(DenyReason::AlreadyExited)?;
    if current.ancestors.contains(&self_pid) {
        return Err(DenyReason::SelfProtection);
    }
    if current.exe_path.as_deref().is_some_and(is_critical) {
        return Err(DenyReason::CriticalProcess);
    }
    let same_start = current.start_time.as_deref() == Some(expected.start_time.as_str());
    let same_path = current
        .exe_path
        .as_deref()
        .is_some_and(|path| path.to_lowercase() == expected.exe_path.to_lowercase());
    if current.pid != expected.pid || !same_start || !same_path {
        return Err(DenyReason::IdentityChanged);
    }
    // Windows lets an unelevated process end an elevated one of the same user (C6.5 E1), so
    // PortSleuth refuses that itself; it never acts above its own privileges.
    match current.more_privileged {
        Some(false) => Ok(()),
        Some(true) => Err(DenyReason::MorePrivileged),
        None => Err(DenyReason::PrivilegeUnknown),
    }
}

/// The details panel's tier for `pid`, from the same rules as `check_termination_allowed`
/// applied to the process as read now (`current`, None when it is not running) and its user.
/// What can be known without an identity (PID 0/4, PortSleuth and its children, a critical
/// path) is reported first; otherwise an unreadable identity is `Unverifiable`. Only a hint:
/// the guard runs again on a held handle right before any terminate.
pub fn termination_tier(
    pid: u32,
    current: Option<&ProcessSnapshot>,
    user: Option<&str>,
    self_pid: u32,
) -> TerminationTier {
    let identity = current.and_then(|c| {
        Some(ProcessIdentity {
            pid,
            start_time: c.start_time.clone()?,
            exe_path: c.exe_path.clone()?,
        })
    });
    let Some(expected) = identity else {
        return if pid == 0 || pid == 4 {
            TerminationTier::Protected
        } else if pid == self_pid || current.is_some_and(|c| c.ancestors.contains(&self_pid)) {
            TerminationTier::PortsleuthProcess
        } else if current
            .and_then(|c| c.exe_path.as_deref())
            .is_some_and(is_critical)
        {
            TerminationTier::Protected
        } else {
            TerminationTier::Unverifiable
        };
    };
    match check_termination_allowed(current.cloned(), &expected, self_pid) {
        Ok(()) if is_caution(&expected.exe_path, user) => TerminationTier::Caution,
        Ok(()) => TerminationTier::Allowed,
        Err(DenyReason::SystemProcess | DenyReason::CriticalProcess) => TerminationTier::Protected,
        Err(DenyReason::SelfProtection) => TerminationTier::PortsleuthProcess,
        Err(DenyReason::MorePrivileged) => TerminationTier::MorePrivileged,
        Err(DenyReason::PrivilegeUnknown) => TerminationTier::PrivilegeUnknown,
        // The identity was built from this very snapshot, so neither can happen.
        Err(DenyReason::AlreadyExited | DenyReason::IdentityChanged) => {
            TerminationTier::Unverifiable
        }
    }
}

/// Service accounts whose processes get the dialog's service warning (Resolution 6).
const SERVICE_ACCOUNTS: [&str; 3] = ["system", "local service", "network service"];

/// A service account's process (with or without the "NT AUTHORITY\" prefix) or one under any
/// drive's `\Windows\` directory, compared without case.
fn is_caution(exe_path: &str, user: Option<&str>) -> bool {
    let service = user.is_some_and(|u| {
        let name = u.rsplit('\\').next().unwrap_or(u).to_lowercase();
        SERVICE_ACCOUNTS.contains(&name.as_str())
    });
    let path = exe_path.to_lowercase();
    let path = path.strip_prefix(r"\\?\").unwrap_or(&path);
    let mut chars = path.chars();
    let in_windows = chars.next().is_some_and(|c| c.is_ascii_alphabetic())
        && chars.as_str().starts_with(r":\windows\");
    service || in_windows
}

/// True for a critical name anywhere under `<drive>:\Windows\System32`, compared without case.
/// Any drive counts because this pure check cannot read %SystemRoot%; that only ever refuses
/// more, never less, than "C:\Windows\System32".
fn is_critical(exe_path: &str) -> bool {
    let path = exe_path.to_lowercase();
    let path = path.strip_prefix(r"\\?\").unwrap_or(&path);
    let Some((dir, name)) = path.rsplit_once('\\') else {
        return false;
    };
    let mut drive = dir.chars();
    let on_drive = drive.next().is_some_and(|c| c.is_ascii_alphabetic());
    let rest = drive.as_str();
    let under_system32 = rest == r":\windows\system32" || rest.starts_with(r":\windows\system32\");
    on_drive && under_system32 && CRITICAL_NAMES.contains(&name)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ME: u32 = 7720;
    const NODE: &str = r"C:\Program Files\nodejs\node.exe";
    const STARTED: &str = "2026-11-29T08:14:03Z";

    fn identity(pid: u32, exe: &str) -> ProcessIdentity {
        ProcessIdentity {
            pid,
            start_time: STARTED.to_owned(),
            exe_path: exe.to_owned(),
        }
    }

    fn snapshot(pid: u32, exe: &str) -> Option<ProcessSnapshot> {
        Some(ProcessSnapshot {
            pid,
            start_time: Some(STARTED.to_owned()),
            exe_path: Some(exe.to_owned()),
            ancestors: vec![9120, 15332],
            more_privileged: Some(false),
        })
    }

    fn check(
        current: Option<ProcessSnapshot>,
        expected: &ProcessIdentity,
    ) -> Result<(), DenyReason> {
        check_termination_allowed(current, expected, ME)
    }

    #[test]
    fn a_normal_matching_process_is_allowed() {
        assert_eq!(check(snapshot(18452, NODE), &identity(18452, NODE)), Ok(()));
    }

    #[test]
    fn a_process_portsleuth_started_is_protected() {
        // PortSleuth's WebView2 child, or anything below it, even with a perfect identity match.
        let exe = r"C:\Program Files (x86)\Microsoft\EdgeWebView\Application\msedgewebview2.exe";
        for ancestors in [vec![ME], vec![8112, ME, 5624]] {
            let mut child = snapshot(8116, exe).unwrap();
            child.ancestors = ancestors.clone();
            assert_eq!(
                check(Some(child), &identity(8116, exe)),
                Err(DenyReason::SelfProtection),
                "{ancestors:?}"
            );
        }
    }

    #[test]
    fn a_process_more_privileged_than_portsleuth_is_refused() {
        // E1: an elevated server, PortSleuth unelevated, identity matching exactly.
        let mut elevated = snapshot(2324, NODE).unwrap();
        elevated.more_privileged = Some(true);
        assert_eq!(
            check(Some(elevated), &identity(2324, NODE)),
            Err(DenyReason::MorePrivileged)
        );
    }

    #[test]
    fn a_process_whose_privilege_cannot_be_compared_is_refused() {
        let mut unknown = snapshot(2324, NODE).unwrap();
        unknown.more_privileged = None;
        assert_eq!(
            check(Some(unknown), &identity(2324, NODE)),
            Err(DenyReason::PrivilegeUnknown)
        );
    }

    #[test]
    fn a_changed_identity_is_reported_before_privilege() {
        // A PID reused by an elevated process: "identity changed" is the accurate reason.
        let mut reused = snapshot(2324, r"C:\Python312\python.exe").unwrap();
        reused.more_privileged = Some(true);
        assert_eq!(
            check(Some(reused), &identity(2324, NODE)),
            Err(DenyReason::IdentityChanged)
        );
    }

    /// Parent PID and start time (seconds) per PID, as the platform would read them.
    fn table(rows: &[(u32, Option<u32>, u64)]) -> impl Fn(u32) -> Option<(Option<u32>, u64)> {
        let rows = rows.to_vec();
        move |pid| rows.iter().find(|r| r.0 == pid).map(|r| (r.1, r.2))
    }

    #[test]
    fn ancestors_follow_parents_that_started_before_their_child() {
        let lookup = table(&[(100, Some(200), 50), (200, Some(300), 40), (300, None, 30)]);
        assert_eq!(ancestors_of(100, &lookup), [200, 300]);
    }

    #[test]
    fn ancestors_stop_at_a_parent_that_exited_or_whose_pid_was_reused() {
        // 200 is gone.
        assert_eq!(
            ancestors_of(100, &table(&[(100, Some(200), 50)])),
            Vec::<u32>::new()
        );
        // 200 started after 100, so it reused the PID of 100's real (exited) parent.
        let reused = table(&[
            (100, Some(200), 50),
            (200, Some(7720), 60),
            (7720, None, 10),
        ]);
        assert_eq!(ancestors_of(100, &reused), Vec::<u32>::new());
    }

    #[test]
    fn ancestors_end_on_a_loop_or_after_a_bounded_depth() {
        let looped = table(&[(100, Some(200), 50), (200, Some(100), 50)]);
        assert_eq!(ancestors_of(100, &looped), [200]);
        let long: Vec<(u32, Option<u32>, u64)> = (1..=100)
            .map(|p| (p, Some(p + 1), 1000 - u64::from(p)))
            .collect();
        assert_eq!(ancestors_of(1, &table(&long)).len(), MAX_ANCESTORS);
    }

    #[test]
    fn a_process_that_is_gone_has_already_exited() {
        assert_eq!(
            check(None, &identity(18452, NODE)),
            Err(DenyReason::AlreadyExited)
        );
    }

    #[test]
    fn portsleuth_never_terminates_itself() {
        let me = r"C:\Program Files\PortSleuth\portsleuth.exe";
        // Even with a perfect identity match.
        assert_eq!(
            check(snapshot(ME, me), &identity(ME, me)),
            Err(DenyReason::SelfProtection)
        );
    }

    #[test]
    fn pid_0_and_pid_4_are_system_processes() {
        for pid in [0, 4] {
            let exe = r"C:\Windows\System32\ntoskrnl.exe";
            assert_eq!(
                check(snapshot(pid, exe), &identity(pid, exe)),
                Err(DenyReason::SystemProcess),
                "PID {pid}"
            );
            // Refused before anything else, even when the process can't be read.
            assert_eq!(
                check(None, &identity(pid, exe)),
                Err(DenyReason::SystemProcess),
                "PID {pid}, unread"
            );
        }
    }

    #[test]
    fn every_critical_windows_process_in_system32_is_refused() {
        for name in [
            "csrss.exe",
            "wininit.exe",
            "winlogon.exe",
            "services.exe",
            "lsass.exe",
            "smss.exe",
        ] {
            let exe = format!(r"C:\Windows\System32\{name}");
            assert_eq!(
                check(snapshot(812, &exe), &identity(812, &exe)),
                Err(DenyReason::CriticalProcess),
                "{name}"
            );
        }
    }

    #[test]
    fn the_critical_match_ignores_case() {
        let exe = r"c:\WINDOWS\system32\LSASS.EXE";
        assert_eq!(
            check(snapshot(812, exe), &identity(812, exe)),
            Err(DenyReason::CriticalProcess)
        );
    }

    #[test]
    fn a_critical_process_on_another_system_drive_is_refused() {
        // The pure guard has no %SystemRoot%, so any drive's \Windows\System32 counts.
        let exe = r"D:\Windows\System32\winlogon.exe";
        assert_eq!(
            check(snapshot(812, exe), &identity(812, exe)),
            Err(DenyReason::CriticalProcess)
        );
    }

    #[test]
    fn a_critical_process_with_a_long_path_prefix_is_refused() {
        let exe = r"\\?\C:\Windows\System32\csrss.exe";
        assert_eq!(
            check(snapshot(812, exe), &identity(812, exe)),
            Err(DenyReason::CriticalProcess)
        );
    }

    #[test]
    fn the_same_name_outside_system32_is_not_critical() {
        for exe in [
            r"C:\tools\lsass.exe",
            r"C:\Windows\lsass.exe",
            r"C:\Windows\SysWOW64\services.exe",
            r"C:\Users\dev\Windows\System32x\smss.exe",
        ] {
            assert_eq!(
                check(snapshot(9100, exe), &identity(9100, exe)),
                Ok(()),
                "{exe}"
            );
        }
    }

    #[test]
    fn a_non_critical_name_in_system32_is_not_critical() {
        let exe = r"C:\Windows\System32\svchost.exe";
        assert_eq!(check(snapshot(1772, exe), &identity(1772, exe)), Ok(()));
    }

    #[test]
    fn a_different_start_time_means_the_identity_changed() {
        let mut current = snapshot(18452, NODE).unwrap();
        current.start_time = Some("2026-11-29T09:40:51Z".to_owned());
        assert_eq!(
            check(Some(current), &identity(18452, NODE)),
            Err(DenyReason::IdentityChanged)
        );
    }

    #[test]
    fn a_different_exe_path_means_the_identity_changed() {
        assert_eq!(
            check(
                snapshot(18452, r"C:\Python312\python.exe"),
                &identity(18452, NODE)
            ),
            Err(DenyReason::IdentityChanged)
        );
    }

    #[test]
    fn an_exe_path_differing_only_in_case_is_the_same_process() {
        assert_eq!(
            check(
                snapshot(18452, r"c:\program files\NODEJS\node.EXE"),
                &identity(18452, NODE)
            ),
            Ok(())
        );
    }

    #[test]
    fn an_unreadable_start_time_or_path_means_the_identity_changed() {
        let mut no_start = snapshot(18452, NODE).unwrap();
        no_start.start_time = None;
        assert_eq!(
            check(Some(no_start), &identity(18452, NODE)),
            Err(DenyReason::IdentityChanged)
        );
        let mut no_path = snapshot(18452, NODE).unwrap();
        no_path.exe_path = None;
        assert_eq!(
            check(Some(no_path), &identity(18452, NODE)),
            Err(DenyReason::IdentityChanged)
        );
    }

    #[test]
    fn a_snapshot_of_another_pid_means_the_identity_changed() {
        assert_eq!(
            check(snapshot(18456, NODE), &identity(18452, NODE)),
            Err(DenyReason::IdentityChanged)
        );
    }

    fn tier(pid: u32, current: Option<ProcessSnapshot>, user: Option<&str>) -> TerminationTier {
        termination_tier(pid, current.as_ref(), user, ME)
    }

    #[test]
    fn the_tier_follows_the_guard_for_readable_processes() {
        assert_eq!(
            tier(18452, snapshot(18452, NODE), Some("dev")),
            TerminationTier::Allowed
        );
        let lsass = r"C:\Windows\System32\lsass.exe";
        assert_eq!(
            tier(812, snapshot(812, lsass), None),
            TerminationTier::Protected
        );
        let webview =
            r"C:\Program Files (x86)\Microsoft\EdgeWebView\Application\msedgewebview2.exe";
        let mut child = snapshot(8116, webview).unwrap();
        child.ancestors = vec![ME];
        assert_eq!(
            tier(8116, Some(child), Some("dev")),
            TerminationTier::PortsleuthProcess
        );
        let mut elevated = snapshot(2324, NODE).unwrap();
        elevated.more_privileged = Some(true);
        assert_eq!(
            tier(2324, Some(elevated.clone()), Some("dev")),
            TerminationTier::MorePrivileged
        );
        elevated.more_privileged = None;
        assert_eq!(
            tier(2324, Some(elevated), Some("dev")),
            TerminationTier::PrivilegeUnknown
        );
    }

    #[test]
    fn what_is_known_without_an_identity_comes_before_unverifiable() {
        let unreadable = |ancestors: Vec<u32>| ProcessSnapshot {
            pid: 8116,
            start_time: None,
            exe_path: None,
            ancestors,
            more_privileged: None,
        };
        assert_eq!(tier(4, None, None), TerminationTier::Protected);
        assert_eq!(
            tier(ME, Some(unreadable(vec![])), None),
            TerminationTier::PortsleuthProcess
        );
        assert_eq!(
            tier(8116, Some(unreadable(vec![9120, ME])), None),
            TerminationTier::PortsleuthProcess
        );
        assert_eq!(
            tier(8116, Some(unreadable(vec![9120])), None),
            TerminationTier::Unverifiable
        );
        // A path without a start time: a critical one is still known to be protected.
        let mut path_only = unreadable(vec![]);
        path_only.exe_path = Some(r"C:\Windows\System32\csrss.exe".to_owned());
        assert_eq!(
            tier(8116, Some(path_only), None),
            TerminationTier::Protected
        );
        assert_eq!(tier(8116, None, None), TerminationTier::Unverifiable);
    }

    #[test]
    fn service_accounts_and_the_windows_directory_get_the_caution_tier() {
        let svchost = r"C:\Windows\System32\svchost.exe";
        assert_eq!(
            tier(1772, snapshot(1772, svchost), Some("dev")),
            TerminationTier::Caution
        );
        for user in [
            "SYSTEM",
            r"NT AUTHORITY\LOCAL SERVICE",
            r"nt authority\network service",
        ] {
            assert_eq!(
                tier(18452, snapshot(18452, NODE), Some(user)),
                TerminationTier::Caution,
                "{user}"
            );
        }
        // Not the Windows directory: a lookalike folder or another drive's tools.
        for exe in [r"C:\WindowsApps\x.exe", r"D:\tools\Windows\x.exe"] {
            assert_eq!(
                tier(9100, snapshot(9100, exe), Some("dev")),
                TerminationTier::Allowed,
                "{exe}"
            );
        }
    }

    #[test]
    fn a_pid_now_owned_by_a_critical_process_is_refused_as_critical() {
        // Both refuse; the stronger reason wins so the message names the real danger.
        assert_eq!(
            check(
                snapshot(812, r"C:\Windows\System32\lsass.exe"),
                &identity(812, NODE)
            ),
            Err(DenyReason::CriticalProcess)
        );
    }
}
