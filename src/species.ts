/**
 * Cat catalogue, mood faces, and deterministic hatching.
 *
 * The six cats come from the bundled "Pet Cats Pack" by LuizMelo (CC0).
 * Hatching is deterministic — the same machine + salt + reroll count always
 * produces the same cat, in the spirit of Claude Code's leaked /buddy.
 */

import * as os from 'node:os';
import * as crypto from 'node:crypto';
import { Mood, Rarity, Species } from './types';

/** ANSI 256-color code used for shiny variants (gold). */
export const SHINY_COLOR = 220;

/** Roughly 1 in 50 hatches is shiny. */
export const SHINY_ODDS = 50;

/** Relative spawn weight per rarity tier. */
export const RARITY_WEIGHT: Record<Rarity, number> = {
  common: 100,
  uncommon: 45,
  rare: 18,
  epic: 5,
};

/** The six cats, mapped to their asset folders. */
export const SPECIES: Species[] = [
  { id: 'ginger', name: 'ginger', rarity: 'common', color: 178, frameDir: 'Cat-1' },
  { id: 'shadow', name: 'shadow', rarity: 'common', color: 240, frameDir: 'Cat-2' },
  { id: 'smoke', name: 'smoke', rarity: 'common', color: 247, frameDir: 'Cat-6' },
  { id: 'siamese', name: 'siamese', rarity: 'uncommon', color: 180, frameDir: 'Cat-3' },
  { id: 'cloud', name: 'cloud', rarity: 'uncommon', color: 254, frameDir: 'Cat-5' },
  { id: 'sphynx', name: 'sphynx', rarity: 'rare', color: 224, frameDir: 'Cat-4' },
];

/** Two animation frames per mood for the 3-character ASCII face. */
const FACES: Record<Mood, [string, string]> = {
  working: ['>_<', '>o<'],
  done: ['^_^', '^o^'],
  waiting: ['O_O', 'o_o'],
  idle: ['._.', '-_-'],
  sleeping: ['u_u', 'z_z'],
  celebrating: ['*o*', '^o^'],
};

/** Speech-bubble text per mood. */
const BUBBLES: Record<Mood, string> = {
  working: 'coding...',
  done: 'done!',
  waiting: 'your move?',
  idle: 'hm~',
  sleeping: 'zzz',
  celebrating: 'level up!',
};

export function faceFor(mood: Mood, frame: number): string {
  return FACES[mood][frame % 2];
}

export function bubbleFor(mood: Mood): string {
  return BUBBLES[mood];
}

export function findSpecies(id: string): Species | undefined {
  return SPECIES.find((s) => s.id === id);
}

/**
 * Deterministically derive a cat + shiny flag from the machine identity,
 * a stable salt, and the reroll counter.
 */
export function deriveHatch(opts: { salt: string; rerolls: number }): {
  species: Species;
  shiny: boolean;
} {
  const seed = `${os.userInfo().username}|${opts.salt}|${opts.rerolls}`;
  const digest = crypto.createHash('sha256').update(seed).digest();

  const roll = digest.readUInt32BE(0) / 0x1_0000_0000;
  const shiny = digest.readUInt32BE(4) % SHINY_ODDS === 0;

  const total = SPECIES.reduce((sum, s) => sum + RARITY_WEIGHT[s.rarity], 0);
  const target = roll * total;

  let acc = 0;
  for (const species of SPECIES) {
    acc += RARITY_WEIGHT[species.rarity];
    if (target < acc) return { species, shiny };
  }
  return { species: SPECIES[0], shiny };
}
