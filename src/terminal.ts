/**
 * ANSI escape-sequence helpers and TTY size probing.
 */

import { execSync } from 'node:child_process';

export const ESC = '\x1b';

/** DEC save / restore cursor — more widely supported than CSI s/u. */
export const SAVE_CURSOR = `${ESC}7`;
export const RESTORE_CURSOR = `${ESC}8`;

export const RESET = `${ESC}[0m`;
export const DIM = `${ESC}[2m`;

/** Move the cursor to a 1-based (row, col). */
export function moveTo(row: number, col: number): string {
  return `${ESC}[${row};${col}H`;
}

/** 256-color foreground. */
export function fg(code: number): string {
  return `${ESC}[38;5;${code}m`;
}

export interface TermSize {
  cols: number;
  rows: number;
}

/**
 * Probe the size of a specific TTY device.
 *
 * The daemon runs detached with no controlling terminal, so it cannot read
 * `process.stdout.columns`. Instead we ask `stty` about the device directly.
 * macOS/BSD use `-f`, Linux uses `-F`.
 */
export function ttySize(ttyPath: string): TermSize | null {
  const flag = process.platform === 'darwin' ? '-f' : '-F';
  try {
    const out = execSync(`stty ${flag} ${ttyPath} size`, {
      encoding: 'utf8',
      timeout: 1500,
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    const parts = out.split(/\s+/);
    const rows = parseInt(parts[0], 10);
    const cols = parseInt(parts[1], 10);
    if (rows > 0 && cols > 0) return { cols, rows };
  } catch {
    // Device gone or stty unavailable.
  }
  return null;
}
