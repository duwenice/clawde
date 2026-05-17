/**
 * Per-session pet state: a tiny JSON file the hooks write and the daemon
 * reads. Each Claude Code session gets its own file, so multiple terminals
 * each keep an independent pet.
 */

import * as fs from 'node:fs';
import { sessionStateFile, ensureDirs } from './paths';
import { Mood, PetState } from './types';

export function readState(sessionId: string): PetState | null {
  try {
    return JSON.parse(
      fs.readFileSync(sessionStateFile(sessionId), 'utf8'),
    ) as PetState;
  } catch {
    return null;
  }
}

export function writeState(state: PetState): void {
  ensureDirs();
  fs.writeFileSync(
    sessionStateFile(state.sessionId),
    JSON.stringify(state, null, 2),
  );
}

export interface MoodUpdate {
  mood: Mood;
  event: string;
  tty?: string;
  cwd?: string;
}

/**
 * Transition a session into a new mood. The `since` timestamp is only reset
 * when the mood actually changes, so decay logic can measure how long a
 * mood has been held.
 */
export function updateMood(sessionId: string, update: MoodUpdate): PetState {
  const previous = readState(sessionId);
  const now = Date.now();

  const state: PetState = {
    sessionId,
    mood: update.mood,
    since: previous && previous.mood === update.mood ? previous.since : now,
    lastSeen: now,
    lastEvent: update.event,
    tty: update.tty ?? previous?.tty,
    cwd: update.cwd ?? previous?.cwd,
  };

  writeState(state);
  return state;
}

export function clearState(sessionId: string): void {
  try {
    fs.unlinkSync(sessionStateFile(sessionId));
  } catch {
    // already gone
  }
}
