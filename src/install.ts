/**
 * Wiring clawde into Claude Code by merging hook entries into
 * ~/.claude/settings.json.
 *
 * Design rules:
 *   - never touch keys we do not own — in particular `statusLine`
 *   - back the file up before writing
 *   - install is idempotent; uninstall removes only our entries
 */

import * as fs from 'node:fs';
import { CLAUDE_DIR, CLAUDE_SETTINGS } from './paths';

/** Hook events clawde listens to. */
const HOOK_EVENTS = [
  'SessionStart',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'Notification',
  'Stop',
  'SessionEnd',
] as const;

/** Tool-scoped events need a matcher; this one matches every tool. */
const MATCHED_EVENTS = new Set(['PreToolUse', 'PostToolUse']);

interface HookEntry {
  type: string;
  command: string;
}
interface HookGroup {
  matcher?: string;
  hooks: HookEntry[];
}
type Settings = {
  hooks?: Record<string, HookGroup[]>;
  [key: string]: unknown;
};

/** The shell command Claude Code will run for every clawde hook event. */
function hookCommand(): string {
  return `"${process.execPath}" "${process.argv[1]}" hook`;
}

/** Does this command string belong to clawde? */
function isClawdeHook(command: string | undefined): boolean {
  return !!command && command.includes('clawde') && /\bhook\b/.test(command);
}

function readSettings(): Settings {
  try {
    return JSON.parse(fs.readFileSync(CLAUDE_SETTINGS, 'utf8')) as Settings;
  } catch {
    return {};
  }
}

function writeSettings(settings: Settings): void {
  fs.mkdirSync(CLAUDE_DIR, { recursive: true });
  if (fs.existsSync(CLAUDE_SETTINGS)) {
    fs.copyFileSync(CLAUDE_SETTINGS, `${CLAUDE_SETTINGS}.clawde-backup`);
  }
  fs.writeFileSync(CLAUDE_SETTINGS, `${JSON.stringify(settings, null, 2)}\n`);
}

export function install(): { added: string[]; skipped: string[] } {
  const settings = readSettings();
  const command = hookCommand();
  const hooks = (settings.hooks ??= {});

  const added: string[] = [];
  const skipped: string[] = [];

  for (const event of HOOK_EVENTS) {
    const groups = (hooks[event] ??= []);
    const present = groups.some((g) =>
      (g.hooks ?? []).some((h) => isClawdeHook(h.command)),
    );
    if (present) {
      skipped.push(event);
      continue;
    }
    const group: HookGroup = { hooks: [{ type: 'command', command }] };
    if (MATCHED_EVENTS.has(event)) group.matcher = '*';
    groups.push(group);
    added.push(event);
  }

  writeSettings(settings);
  return { added, skipped };
}

export function uninstall(): { removed: number } {
  const settings = readSettings();
  if (!settings.hooks) return { removed: 0 };

  let removed = 0;

  for (const event of Object.keys(settings.hooks)) {
    const groups = settings.hooks[event] ?? [];
    const kept: HookGroup[] = [];

    for (const group of groups) {
      const hooks = (group.hooks ?? []).filter((h) => {
        if (isClawdeHook(h.command)) {
          removed += 1;
          return false;
        }
        return true;
      });
      if (hooks.length > 0) kept.push({ ...group, hooks });
    }

    if (kept.length > 0) settings.hooks[event] = kept;
    else delete settings.hooks[event];
  }

  if (Object.keys(settings.hooks).length === 0) delete settings.hooks;

  writeSettings(settings);
  return { removed };
}
