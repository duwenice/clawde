/**
 * TTY device discovery and a thin write channel.
 *
 * Claude Code spawns hook and statusLine processes without a controlling
 * terminal, so `/dev/tty` is unreliable (it may resolve to Ink's internal
 * PTY, whose contents Claude Code immediately overwrites). Instead we walk
 * the process tree via `ps` to find an ancestor that owns a real terminal
 * device, and write straight to that device.
 *
 * Technique adapted from the open-source `claude-pet` project.
 *
 * Platforms:  macOS -> /dev/ttysNNN   Linux -> /dev/pts/N
 */

import * as fs from 'node:fs';
import { execSync } from 'node:child_process';

/**
 * Walk up the process tree (up to 15 levels) and return the path of the
 * first ancestor that owns a real TTY device, or null if none is found.
 */
export function discoverTTYPath(): string | null {
  let pid = process.ppid;

  for (let depth = 0; depth < 15; depth++) {
    let info: string;
    try {
      info = execSync(`ps -o ppid=,tty= -p ${pid}`, {
        encoding: 'utf8',
        timeout: 2000,
        stdio: ['pipe', 'pipe', 'pipe'],
      }).trim();
    } catch {
      return null;
    }

    const parts = info.split(/\s+/);
    if (parts.length < 2) return null;

    const parentPid = parseInt(parts[0], 10);
    const tty = parts[1];

    if (tty && tty !== '??' && tty !== '?') {
      return tty.startsWith('/dev/') ? tty : `/dev/${tty}`;
    }

    if (!parentPid || parentPid <= 1) return null;
    pid = parentPid;
  }

  return null;
}

/** An open, writable handle on a terminal device. */
export interface TTYChannel {
  readonly path: string;
  /** Returns false if the write failed (device gone, etc.). */
  write(data: string): boolean;
  close(): void;
}

/** Open a TTY device for writing. Returns null if it cannot be opened. */
export function openTTY(devicePath: string): TTYChannel | null {
  let fd: number;
  try {
    fd = fs.openSync(devicePath, 'w');
  } catch {
    return null;
  }

  let closed = false;
  return {
    path: devicePath,
    write(data: string): boolean {
      if (closed) return false;
      try {
        fs.writeSync(fd, data);
        return true;
      } catch {
        return false;
      }
    },
    close(): void {
      if (closed) return;
      closed = true;
      try {
        fs.closeSync(fd);
      } catch {
        // already closed
      }
    },
  };
}
