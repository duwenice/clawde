/**
 * Filesystem locations used by clawde.
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

export const HOME = os.homedir();

/** clawde's own data directory. */
export const CLAWDE_DIR = path.join(HOME, '.clawde');
export const SESSIONS_DIR = path.join(CLAWDE_DIR, 'sessions');
export const CONFIG_FILE = path.join(CLAWDE_DIR, 'config.json');
export const LOG_FILE = path.join(CLAWDE_DIR, 'clawde.log');

/** Claude Code's directory and settings file. */
export const CLAUDE_DIR = path.join(HOME, '.claude');
export const CLAUDE_SETTINGS = path.join(CLAUDE_DIR, 'settings.json');

export function sessionStateFile(sessionId: string): string {
  return path.join(SESSIONS_DIR, `${safe(sessionId)}.json`);
}

export function sessionPidFile(sessionId: string): string {
  return path.join(SESSIONS_DIR, `${safe(sessionId)}.pid`);
}

/** Create clawde's data directories if they do not exist. */
export function ensureDirs(): void {
  fs.mkdirSync(SESSIONS_DIR, { recursive: true });
}

/** Strip anything that is not filename-safe from a session id. */
function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'default';
}
