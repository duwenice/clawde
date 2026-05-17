/**
 * Sprite loading.
 *
 * The pet is rendered from the bundled "Pet Cats Pack" by LuizMelo (CC0).
 * Each animation is a horizontal strip of 50x50 frames; this module decodes
 * a strip, slices it into frames, integer-scales a frame up, and re-encodes
 * it as a PNG for the Kitty graphics renderer.
 *
 * Mood -> animation mapping turns Claude Code's activity into cat behaviour:
 * a working cat paces, a finished cat meows, an idle cat sits, etc.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { Mood } from './types';
import { decodePNG } from './pngdec';
import { encodePNG } from './png';
import { findSpecies } from './species';

/** Source frame size in the asset strips. */
const FRAME = 50;

/** Integer upscale factor (kept integer so the pixel art stays crisp). */
const SCALE = 3;

/**
 * Estimated terminal-cell footprint of the displayed sprite.
 *
 * The image is shown at native pixel size (no cell scaling), so its real
 * footprint depends on the terminal's cell size. These values are only used
 * to position the pet near the bottom-right corner.
 */
export const PET_COLS = 17;
export const PET_ROWS = 8;

interface Pose {
  /** asset file name (without the `Cat-N-` prefix or `.png`) */
  file: string;
  /** which frame of that strip to use as the still pose */
  still: number;
}

/**
 * Which cat pose each mood shows.
 *
 * v1 is intentionally static — one frame per mood — because re-transmitting
 * frames many times a second flickers. Flicker-free animation (pre-loading
 * frames into the terminal) is a planned follow-up.
 */
const MOOD_POSE: Record<Mood, Pose> = {
  idle: { file: 'Idle', still: 0 },
  working: { file: 'Walk', still: 0 },
  done: { file: 'Meow', still: 2 },
  waiting: { file: 'Sitting', still: 0 },
  sleeping: { file: 'Sleeping1', still: 0 },
  celebrating: { file: 'Stretching', still: 6 },
};

/** Every mood — derived from MOOD_POSE so it can never drift out of sync. */
export const ALL_MOODS = Object.keys(MOOD_POSE) as Mood[];

function assetsDir(): string {
  return path.join(__dirname, '..', 'assets', 'cats');
}

function frameDirFor(speciesId: string): string {
  return findSpecies(speciesId)?.frameDir ?? 'Cat-3';
}

// --- frame decoding & slicing ----------------------------------------------

/** Decoded 50x50 RGBA frames, keyed by `<frameDir>:<file>`. */
const stripCache = new Map<string, Buffer[]>();

function loadFrames(frameDir: string, file: string): Buffer[] {
  const key = `${frameDir}:${file}`;
  const cached = stripCache.get(key);
  if (cached) return cached;

  const png = fs.readFileSync(
    path.join(assetsDir(), frameDir, `${frameDir}-${file}.png`),
  );
  const img = decodePNG(png);
  const count = Math.max(1, Math.floor(img.width / FRAME));

  const frames: Buffer[] = [];
  for (let i = 0; i < count; i++) {
    const frame = Buffer.alloc(FRAME * FRAME * 4);
    for (let y = 0; y < FRAME; y++) {
      const srcOff = (y * img.width + i * FRAME) * 4;
      img.data.copy(frame, y * FRAME * 4, srcOff, srcOff + FRAME * 4);
    }
    frames.push(addOutline(frame, FRAME));
  }

  stripCache.set(key, frames);
  return frames;
}

// A soft light rim so dark cats stay visible on dark terminals.
const OUTLINE: [number, number, number] = [248, 246, 238];
const OUTLINE_ALPHA = 220;
const OPAQUE_AT = 128;
const SOLID_AT = 24;
const OUTLINE_PASSES = 2;

/**
 * Add a light outline halo around the sprite silhouette.
 *
 * Each pass turns transparent pixels that touch an opaque pixel into the
 * outline color; running it twice yields a 2px rim. Works on any terminal
 * background — a black cat on a black terminal would otherwise vanish.
 */
function addOutline(frame: Buffer, size: number): Buffer {
  let buf = frame;
  for (let pass = 0; pass < OUTLINE_PASSES; pass++) {
    const next = Buffer.from(buf);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        if (buf[i + 3] >= SOLID_AT) continue; // already part of the sprite

        let touches = false;
        for (let dy = -1; dy <= 1 && !touches; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
            if (buf[(ny * size + nx) * 4 + 3] >= OPAQUE_AT) {
              touches = true;
              break;
            }
          }
        }
        if (touches) {
          next[i] = OUTLINE[0];
          next[i + 1] = OUTLINE[1];
          next[i + 2] = OUTLINE[2];
          next[i + 3] = OUTLINE_ALPHA;
        }
      }
    }
    buf = next;
  }
  return buf;
}

/** Integer-scale a 50x50 RGBA frame and encode it as a PNG. */
function scaleAndEncode(frame: Buffer): Buffer {
  const w = FRAME * SCALE;
  const h = FRAME * SCALE;
  const out = Buffer.alloc(w * h * 4);

  for (let y = 0; y < FRAME; y++) {
    for (let x = 0; x < FRAME; x++) {
      const s = (y * FRAME + x) * 4;
      const r = frame[s];
      const g = frame[s + 1];
      const b = frame[s + 2];
      const a = frame[s + 3];
      for (let dy = 0; dy < SCALE; dy++) {
        let o = ((y * SCALE + dy) * w + x * SCALE) * 4;
        for (let dx = 0; dx < SCALE; dx++) {
          out[o] = r;
          out[o + 1] = g;
          out[o + 2] = b;
          out[o + 3] = a;
          o += 4;
        }
      }
    }
  }
  return encodePNG(out, w, h);
}

// --- public API -------------------------------------------------------------

/** Encoded scaled PNGs, keyed by `<speciesId>:<mood>`. */
const pngCache = new Map<string, Buffer>();

/** Get the encoded PNG sprite for a species in a given mood. */
export function petPng(speciesId: string, mood: Mood): Buffer {
  const key = `${speciesId}:${mood}`;
  const cached = pngCache.get(key);
  if (cached) return cached;

  const pose = MOOD_POSE[mood];
  const frames = loadFrames(frameDirFor(speciesId), pose.file);
  const index = Math.min(Math.max(pose.still, 0), frames.length - 1);

  const png = scaleAndEncode(frames[index]);
  pngCache.set(key, png);
  return png;
}
