/**
 * Tiny append-only file logger.
 *
 * The daemon runs detached with no console, so diagnostics go to
 * ~/.clawde/clawde.log instead of stdout/stderr.
 */

import * as fs from 'node:fs';
import { LOG_FILE, ensureDirs } from './paths';

export function log(message: string): void {
  try {
    ensureDirs();
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${message}\n`);
  } catch {
    // Logging must never crash the caller.
  }
}
