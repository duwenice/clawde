/**
 * Shared type definitions for clawde.
 */

/**
 * The pet's state. Most are derived from Claude Code hook events;
 * `celebrating` is triggered by a care level-up.
 */
export type Mood =
  | 'working'
  | 'done'
  | 'waiting'
  | 'idle'
  | 'sleeping'
  | 'celebrating';

/** Rarity tiers — a nod to Claude Code's leaked /buddy system. */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic';

/** A pet species definition — one of the bundled cats. */
export interface Species {
  id: string;
  name: string;
  rarity: Rarity;
  /** ANSI 256-color code used to tint ASCII previews / the status line. */
  color: number;
  /** Asset folder holding this cat's animation strips, e.g. "Cat-3". */
  frameDir: string;
}

/** Per-session pet state, persisted to ~/.clawde/sessions/<id>.json. */
export interface PetState {
  sessionId: string;
  mood: Mood;
  /** epoch ms when this mood was first entered */
  since: number;
  /** epoch ms of the most recent hook event (liveness signal) */
  lastSeen: number;
  /** name of the last hook event, for debugging */
  lastEvent: string;
  /** discovered TTY device path for this session, if any */
  tty?: string;
  /** working directory reported by the hook */
  cwd?: string;
}

/** Global clawde configuration, persisted to ~/.clawde/config.json. */
export interface Config {
  /** chosen species id; null means "derive deterministically" */
  species: string | null;
  /** whether the pet is a shiny variant */
  shiny: boolean;
  /** how many times the egg has been re-rolled */
  rerolls: number;
  /** stable per-machine salt for deterministic hatching */
  salt: string;
  /** draw the main-screen overlay */
  overlay: boolean;
  /** horizontal anchor as a fraction (0..1) of terminal width */
  anchorX: number;
  /** times the pet has been petted */
  affection: number;
  /** times the pet has been fed */
  meals: number;
  /** current care level */
  level: number;
  /** epoch ms until which the cat is celebrating a level-up */
  celebrateUntil: number;
}
