/**
 * Care levels.
 *
 * Every message you send Claude looks after the cat (see hook.ts). Total
 * care = pets + meals; crossing a threshold levels the cat up and triggers
 * a short on-screen celebration.
 */

import { Config } from './types';

/** Total care needed to reach each level (index = level). */
export const LEVEL_THRESHOLDS = [0, 12, 30, 60, 110, 190, 320, 520, 820];

/** How long the cat celebrates a level-up, in milliseconds. */
export const CELEBRATE_MS = 6000;

/** Total accumulated care. */
export function totalCare(config: Config): number {
  return config.affection + config.meals;
}

/** The care level for a given total. */
export function careLevel(total: number): number {
  let level = 0;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (total >= LEVEL_THRESHOLDS[i]) level = i;
  }
  return level;
}

/**
 * Recompute the level from current care. If it rose, update the config and
 * start a celebration window. Returns the new level, or null if unchanged.
 *
 * Mutates `config` — the caller is expected to save it.
 */
export function checkLevelUp(config: Config): number | null {
  const level = careLevel(totalCare(config));
  if (level > config.level) {
    config.level = level;
    config.celebrateUntil = Date.now() + CELEBRATE_MS;
    return level;
  }
  return null;
}
