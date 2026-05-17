/**
 * ASCII speech bubbles for the pet's stdout replies (`ask`, `pet`, `feed`).
 *
 * Width is measured in display columns, so CJK text — which is double-width
 * and has no spaces to break on — wraps correctly.
 */

/** Display width of a code point (CJK / fullwidth count as 2). */
function charWidth(cp: number): number {
  if (
    (cp >= 0x1100 && cp <= 0x115f) || // Hangul Jamo
    (cp >= 0x2e80 && cp <= 0xa4cf) || // CJK radicals .. Yi
    (cp >= 0xac00 && cp <= 0xd7a3) || // Hangul syllables
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK compatibility ideographs
    (cp >= 0xfe30 && cp <= 0xfe4f) || // CJK compatibility forms
    (cp >= 0xff00 && cp <= 0xff60) || // fullwidth forms
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1faff) // emoji & symbols
  ) {
    return 2;
  }
  return 1;
}

/** Display width of a whole string. */
export function displayWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += charWidth(ch.codePointAt(0) ?? 0);
  return w;
}

/**
 * Word-wrap to a maximum display width. Breaks on spaces when it can and
 * mid-string otherwise (so spaceless CJK still wraps).
 */
export function wrapText(text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    let width = 0;
    let lastSpace = -1;

    for (const ch of paragraph) {
      const cw = charWidth(ch.codePointAt(0) ?? 0);
      if (width + cw > maxWidth && line !== '') {
        if (lastSpace >= 0 && lastSpace < line.length - 1) {
          lines.push(line.slice(0, lastSpace));
          line = line.slice(lastSpace + 1);
        } else {
          lines.push(line);
          line = '';
        }
        width = displayWidth(line);
        lastSpace = -1;
      }
      if (ch === ' ') lastSpace = line.length;
      line += ch;
      width += cw;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Render text inside a rounded speech bubble. Returns the bubble lines.
 */
export function speechBubble(text: string, maxWidth = 42): string[] {
  const wrapped = wrapText(text.trim() || '...', maxWidth);
  const inner = Math.max(...wrapped.map(displayWidth), 1);

  const top = `╭${'─'.repeat(inner + 2)}╮`;
  const bottom = `╰${'─'.repeat(inner + 2)}╯`;
  const body = wrapped.map((line) => {
    const pad = ' '.repeat(inner - displayWidth(line));
    return `│ ${line}${pad} │`;
  });

  return [top, ...body, bottom];
}
