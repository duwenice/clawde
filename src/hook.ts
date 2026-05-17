/**
 * Claude Code hook handler.
 *
 * Registered for several hook events; reads the event payload from stdin,
 * updates the session's mood, and makes sure the animation daemon is alive.
 *
 * This runs on Claude Code's critical path, so it must be fast, never throw,
 * and print nothing to stdout (some events feed stdout back to Claude).
 */

import { spawn } from 'node:child_process';
import { readState, updateMood, clearState } from './state';
import { discoverTTYPath } from './tty';
import { MOOD_BY_EVENT } from './mood';
import { loadConfig, saveConfig } from './config';
import { checkLevelUp } from './care';
import { daemonRunning, signalDaemonStop } from './pidfile';
import { readStdin } from './stdin';
import { log } from './log';

interface HookPayload {
  session_id?: string;
  hook_event_name?: string;
  cwd?: string;
}

export async function runHook(): Promise<void> {
  let payload: HookPayload = {};
  try {
    const raw = await readStdin();
    if (raw.trim()) payload = JSON.parse(raw) as HookPayload;
  } catch {
    // Malformed payload — fall through with defaults.
  }

  const sessionId = String(payload.session_id || 'default');
  const event = String(payload.hook_event_name || 'unknown');
  const cwd = payload.cwd ? String(payload.cwd) : undefined;

  if (event === 'SessionEnd') {
    signalDaemonStop(sessionId);
    clearState(sessionId);
    return;
  }

  // A session's TTY never changes, so prefer the cached value and only pay
  // the process-tree walk when it has not been discovered yet.
  const tty = readState(sessionId)?.tty ?? discoverTTYPath() ?? undefined;
  updateMood(sessionId, { mood: MOOD_BY_EVENT[event] ?? 'idle', event, tty, cwd });

  // Every message you send Claude looks after the cat: a coin flip decides
  // whether this counts as a feed or a pet.
  if (event === 'UserPromptSubmit') {
    careForPet();
  }

  ensureDaemon(sessionId, tty);
}

/** Randomly feed or pet the cat — called once per user prompt. */
function careForPet(): void {
  try {
    const config = loadConfig();
    if (Math.random() < 0.5) config.affection += 1;
    else config.meals += 1;
    checkLevelUp(config);
    saveConfig(config);
  } catch {
    // Care is a nicety — never let it break the hook.
  }
}

/** Spawn a detached daemon for the session unless one is already running. */
function ensureDaemon(sessionId: string, tty?: string): void {
  if (daemonRunning(sessionId)) return;

  const args = [process.argv[1], 'daemon', '--session', sessionId];
  if (tty) args.push('--tty', tty);

  try {
    const child = spawn(process.execPath, args, {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
  } catch (err) {
    log(`hook: failed to spawn daemon: ${String(err)}`);
  }
}
