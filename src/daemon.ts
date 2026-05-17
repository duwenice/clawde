/**
 * The animation daemon.
 *
 * One daemon runs per Claude Code session. It is spawned (detached) by the
 * hook handler, reads the session's state file, and draws the pet with the
 * Kitty graphics renderer.
 *
 * It redraws only when the pet or its position changes — never on a bare
 * timer — so a calm pet never flickers. While Claude works the screen
 * scrolls, so the pet is re-pinned often during that mood only.
 *
 * Lifecycle:
 *   - single-instance per session via an atomically-claimed pidfile
 *   - exits when the state file disappears, after long inactivity, or after
 *     too many consecutive TTY write failures (terminal closed)
 *   - on exit it deletes the pet from the screen
 */

import { ensureDirs } from './paths';
import { readState } from './state';
import { Config } from './types';
import { loadConfig, resolveSpecies } from './config';
import { claimPidFile, releasePidFile } from './pidfile';
import { discoverTTYPath, openTTY } from './tty';
import { ttySize, TermSize } from './terminal';
import { KittyRenderer, deleteAllImages } from './renderers/kitty';
import { petPng, PET_COLS, PET_ROWS } from './sprite';
import { displayMood } from './mood';
import { log } from './log';

const TICK_MS = 120;
/** Terminal size changes only on resize — probing `stty` is comparatively heavy. */
const SIZE_REFRESH_MS = 5000;
/** Config rarely changes; re-reading it every tick would be wasteful. */
const CONFIG_REFRESH_MS = 1000;
/** While Claude works the screen scrolls, so re-pin the pet often. */
const WORKING_REFRESH_MS = 200;
/** Otherwise the screen is calm — redraw rarely, just as scroll insurance. */
const CALM_REFRESH_MS = 4000;
const INACTIVITY_LIMIT_MS = 12 * 60 * 1000;
const MAX_WRITE_FAILS = 25;

/** Rows kept clear at the bottom for Claude Code's input box. */
const BOTTOM_RESERVED = 2;

export function runDaemon(sessionId: string, ttyArg?: string): void {
  ensureDirs();
  if (!claimPidFile(sessionId)) {
    process.exit(0); // another daemon already owns this session
  }

  const ttyPath =
    ttyArg || readState(sessionId)?.tty || discoverTTYPath() || '';
  if (!ttyPath) {
    log(`daemon ${sessionId}: no TTY device found, exiting`);
    releasePidFile(sessionId);
    process.exit(0);
  }

  const channel = openTTY(ttyPath);
  if (!channel) {
    log(`daemon ${sessionId}: cannot open ${ttyPath}, exiting`);
    releasePidFile(sessionId);
    process.exit(0);
  }

  log(`daemon ${sessionId}: started (pid ${process.pid}, tty ${ttyPath})`);

  // Clear any images left behind by a previous crashed daemon.
  deleteAllImages(channel);
  const renderer = new KittyRenderer(channel);

  let size: TermSize = ttySize(ttyPath) ?? { cols: 80, rows: 24 };
  let sizeAccum = 0;

  // Config and the resolved species are cached; `resolveSpecies` hashes the
  // machine identity, so recomputing it every tick would be wasteful.
  let config: Config = loadConfig();
  let species = resolveSpecies(config).species;
  let configAccum = 0;

  let writeFails = 0;
  let lastKey = '';
  let lastRenderAt = 0;

  const stop = (reason: string): void => {
    clearInterval(timer);
    renderer.clear();
    deleteAllImages(channel);
    channel.close();
    releasePidFile(sessionId);
    log(`daemon ${sessionId}: stopped (${reason})`);
    process.exit(0);
  };

  const timer = setInterval(() => {
    const state = readState(sessionId);
    if (!state) {
      stop('state file removed');
      return;
    }
    if (Date.now() - state.lastSeen > INACTIVITY_LIMIT_MS) {
      stop('session inactive');
      return;
    }

    sizeAccum += TICK_MS;
    if (sizeAccum >= SIZE_REFRESH_MS) {
      sizeAccum = 0;
      const probed = ttySize(ttyPath);
      if (probed) size = probed;
    }

    configAccum += TICK_MS;
    if (configAccum >= CONFIG_REFRESH_MS) {
      configAccum = 0;
      config = loadConfig();
      species = resolveSpecies(config).species;
    }

    if (!config.overlay) {
      renderer.clear();
      lastKey = '';
      return;
    }

    // Terminal too small to host the pet — skip this tick.
    if (size.cols < PET_COLS + 2 || size.rows < PET_ROWS + BOTTOM_RESERVED + 2) {
      return;
    }

    const mood = displayMood(state, config);
    const col = Math.max(1, size.cols - PET_COLS - 1);
    const row = Math.max(1, size.rows - PET_ROWS - BOTTOM_RESERVED);

    // Skip the redraw unless something changed; the refresh window is short
    // only while working (the screen scrolls then), so a calm pet is
    // effectively never redrawn and cannot flicker.
    const key = `${species.id}|${mood}|${row}|${col}`;
    const now = Date.now();
    const refreshMs = mood === 'working' ? WORKING_REFRESH_MS : CALM_REFRESH_MS;
    if (key === lastKey && now - lastRenderAt < refreshMs) {
      return;
    }
    lastKey = key;
    lastRenderAt = now;

    if (renderer.renderFrame(petPng(species.id, mood), row, col)) {
      writeFails = 0;
    } else {
      writeFails += 1;
      if (writeFails > MAX_WRITE_FAILS) stop('TTY write failures');
    }
  }, TICK_MS);

  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}
