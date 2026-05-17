/**
 * Per-session daemon pidfiles.
 *
 * One daemon runs per Claude Code session; its pid is recorded in a pidfile
 * so duplicates can be prevented and the daemon can be signalled to stop.
 */

import * as fs from 'node:fs';
import { sessionPidFile } from './paths';

/** Is `pid` a live process? */
function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0); // signal 0 only probes; it never kills
    return true;
  } catch {
    return false;
  }
}

/** The pid recorded for a session, or null if there is none. */
function readPid(sessionId: string): number | null {
  try {
    const pid = parseInt(
      fs.readFileSync(sessionPidFile(sessionId), 'utf8').trim(),
      10,
    );
    return pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

/** Is a daemon currently running for this session? */
export function daemonRunning(sessionId: string): boolean {
  const pid = readPid(sessionId);
  return pid !== null && pid !== process.pid && isAlive(pid);
}

/** Ask the session's daemon to shut down. */
export function signalDaemonStop(sessionId: string): void {
  const pid = readPid(sessionId);
  if (pid === null) return;
  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    // already gone
  }
}

/**
 * Atomically claim the pidfile for the current process.
 *
 * `open` with the `wx` flag fails if the file already exists, so the claim
 * is a single atomic step — no time-of-check/time-of-use race even when
 * several hook events spawn daemons at once. A stale pidfile (dead owner)
 * is removed and the claim retried.
 */
export function claimPidFile(sessionId: string): boolean {
  const path = sessionPidFile(sessionId);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fd = fs.openSync(path, 'wx');
      fs.writeSync(fd, String(process.pid));
      fs.closeSync(fd);
      return true;
    } catch {
      if (daemonRunning(sessionId)) return false;
      try {
        fs.unlinkSync(path); // stale — clear it and retry
      } catch {
        // someone else cleared it first
      }
    }
  }
  return false;
}

/** Remove the current process's pidfile. */
export function releasePidFile(sessionId: string): void {
  try {
    fs.unlinkSync(sessionPidFile(sessionId));
  } catch {
    // already gone
  }
}
