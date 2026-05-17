/**
 * ASCII rendering for terminal/stdout previews.
 *
 * The main pet is a pixel sprite (see sprite.ts); this small ASCII cat is
 * only used by stdout commands (`show`, `hatch`, the banner) and is the
 * same for every species.
 */

import { Mood } from './types';
import { bubbleFor, faceFor } from './species';

export interface RenderedPet {
  /** three art lines, with the mood face substituted in */
  art: [string, string, string];
  bubble: string;
}

/** Render a generic ASCII cat for a given mood and animation frame. */
export function renderPet(mood: Mood, frame: number): RenderedPet {
  const face = faceFor(mood, frame);
  return {
    art: [' /\\_/\\ ', `( ${face} )`, ' > ^ <  '],
    bubble: bubbleFor(mood),
  };
}
