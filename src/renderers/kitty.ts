/**
 * Kitty graphics protocol renderer.
 *
 * Why graphics instead of text: a placed image can be *deleted* by id, even
 * after the terminal has scrolled it into the scrollback. Text can only be
 * overwritten at a fixed viewport position, so scrolled copies of an ASCII
 * pet smear permanently. Images do not.
 *
 * Each frame is one atomic TTY write that displays the new image and then
 * deletes the previous one — the new image is up before the old is removed,
 * so there is no blank gap and no flicker. The caller is expected to redraw
 * only when something actually changes (see the daemon), not on a timer.
 *
 * Protocol: https://sw.kovidgoyal.net/kitty/graphics-protocol/
 * Technique (double-buffered ids, q=2, z=1000, K=1) adapted from `claude-pet`.
 */

import { TTYChannel } from '../tty';

/** Max base64 bytes per Kitty protocol chunk. */
const CHUNK_SIZE = 4096;

const SAVE = '\x1b[s';
const RESTORE = '\x1b[u';

/**
 * Build the escape sequence that transmits a PNG and displays it at a
 * 1-based (row, col). The image is shown at native pixel size — no `c`/`r`
 * cell scaling — so the terminal never re-samples and blurs the pixel art.
 */
function buildTransmit(
  png: Buffer,
  imageId: number,
  row: number,
  col: number,
): string {
  const b64 = png.toString('base64');
  const chunks: string[] = [];
  for (let i = 0; i < b64.length; i += CHUNK_SIZE) {
    chunks.push(b64.slice(i, i + CHUNK_SIZE));
  }
  if (chunks.length === 0) return '';

  const parts: string[] = [SAVE, `\x1b[${row};${col}H`];
  for (let i = 0; i < chunks.length; i++) {
    const isLast = i === chunks.length - 1;
    let params: string;
    if (i === 0) {
      // a=T transmit+display  f=100 PNG  i= id  p=1 placement  q=2 quiet
      // z=1000 above text     K=1 persistent placement (Ghostty extension)
      params = `a=T,f=100,i=${imageId},p=1,q=2,z=1000,K=1` + (isLast ? '' : ',m=1');
    } else {
      params = `m=${isLast ? 0 : 1}`;
    }
    parts.push(`\x1b_G${params};${chunks[i]}\x1b\\`);
  }
  parts.push(RESTORE);
  return parts.join('');
}

/** Build the escape sequence that deletes an image (and its placements). */
function buildDelete(imageId: number): string {
  return `\x1b_Ga=d,d=i,i=${imageId},q=2\x1b\\`;
}

/** Delete every Kitty image — used on shutdown / startup cleanup. */
export function deleteAllImages(tty: TTYChannel): void {
  tty.write('\x1b_Ga=d,d=a,q=2\x1b\\');
}

/**
 * Frame renderer with double-buffered image ids. The new image is displayed
 * and the previous one deleted within a single TTY write.
 */
export class KittyRenderer {
  private readonly tty: TTYChannel;
  private currentId: number;
  private nextId: number;
  private placed = false;

  constructor(tty: TTYChannel, startId = 7100) {
    this.tty = tty;
    this.currentId = startId;
    this.nextId = startId + 1;
  }

  /** Draw one frame at a 1-based (row, col). Returns false on TTY failure. */
  renderFrame(png: Buffer, row: number, col: number): boolean {
    const oldId = this.currentId;
    this.currentId = this.nextId;
    this.nextId = oldId;

    const out =
      buildTransmit(png, this.currentId, row, col) +
      (this.placed ? buildDelete(oldId) : '');
    this.placed = true;
    return this.tty.write(out);
  }

  /** Remove the pet from the screen. */
  clear(): void {
    if (!this.placed) return;
    this.tty.write(buildDelete(this.currentId) + buildDelete(this.nextId));
    this.placed = false;
  }
}
