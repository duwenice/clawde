/**
 * Status-line renderer.
 *
 * Produces a single colored line such as `(>_<) cat coding...`, suitable for
 * embedding in a Claude Code statusLine command. This is the stable fallback
 * for terminals or workflows where the main-screen overlay is not wanted.
 */

import { RESET, DIM, fg } from '../terminal';
import { Mood, Species } from '../types';
import { faceFor, bubbleFor } from '../species';

export function renderStatusline(
  species: Species,
  color: number,
  mood: Mood,
  frame: number,
): string {
  const face = faceFor(mood, frame);
  return (
    `${fg(color)}(${face})${RESET} ` +
    `${species.name} ` +
    `${DIM}${bubbleFor(mood)}${RESET}`
  );
}
