/**
 * Mood derivation: maps hook events to moods, and decays the stored mood
 * over time so the pet settles down on its own.
 */

import { Config, Mood, PetState } from './types';

/** Which mood each Claude Code hook event puts the pet into. */
export const MOOD_BY_EVENT: Record<string, Mood> = {
  SessionStart: 'idle',
  UserPromptSubmit: 'working',
  PreToolUse: 'working',
  PostToolUse: 'working',
  Notification: 'waiting',
  Stop: 'done',
};

const DONE_LINGER_MS = 4_000;
const WORKING_STALE_MS = 45_000;
const IDLE_TO_SLEEP_MS = 120_000;

/**
 * Resolve the mood the pet should actually display right now, decaying the
 * stored mood based on how long it has been held:
 *
 *   done     -> idle      after a few seconds of celebration
 *   working  -> idle      if no hook arrived for a while (Claude likely
 *                         finished without a Stop event)
 *   idle     -> sleeping  after a long quiet stretch
 */
export function effectiveMood(state: PetState): Mood {
  const now = Date.now();

  switch (state.mood) {
    case 'done':
      return now - state.since > DONE_LINGER_MS ? 'idle' : 'done';
    case 'working':
      return now - state.lastSeen > WORKING_STALE_MS ? 'idle' : 'working';
    case 'idle':
    case 'sleeping':
      return now - state.since > IDLE_TO_SLEEP_MS ? 'sleeping' : 'idle';
    default:
      return state.mood;
  }
}

/**
 * The mood to actually display: a care level-up celebration overrides the
 * hook-driven mood. Falls back to `idle` when there is no session state.
 */
export function displayMood(state: PetState | null, config: Config): Mood {
  if (config.celebrateUntil > Date.now()) return 'celebrating';
  return state ? effectiveMood(state) : 'idle';
}
