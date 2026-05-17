#!/usr/bin/env node
/**
 * clawde — an ASCII pet that lives in your Claude Code terminal.
 *
 * Command-line entry point and subcommand dispatch.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { Mood } from './types';
import { CLAWDE_DIR, CLAUDE_SETTINGS, SESSIONS_DIR } from './paths';
import { loadConfig, saveConfig, resolveSpecies } from './config';
import { SPECIES, findSpecies, deriveHatch } from './species';
import { renderPet } from './render';
import { renderStatusline } from './renderers/statusline';
import { KittyRenderer, deleteAllImages } from './renderers/kitty';
import { petPng, ALL_MOODS, PET_COLS, PET_ROWS } from './sprite';
import { discoverTTYPath, openTTY } from './tty';
import { readState } from './state';
import { displayMood } from './mood';
import { checkLevelUp } from './care';
import { speechBubble } from './bubble';
import { readStdin } from './stdin';
import { install, uninstall } from './install';
import { runHook } from './hook';
import { runDaemon } from './daemon';
import { RESET, DIM, fg } from './terminal';

/** A single requested mood (if valid), otherwise every mood. */
function moodsFromArgs(args: string[]): Mood[] {
  const requested = args[0];
  return requested && (ALL_MOODS as string[]).includes(requested)
    ? [requested as Mood]
    : ALL_MOODS;
}

function version(): string {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'),
    );
    return String(pkg.version ?? '0.0.0');
  } catch {
    return '0.0.0';
  }
}

/** Render a generic ASCII pet as colored stdout lines for a given mood. */
function petBlock(mood: Mood, frame = 0): string[] {
  const { species, color } = resolveSpecies(loadConfig());
  const pet = renderPet(mood, frame);
  return [
    fg(color) + pet.art[0] + RESET,
    fg(color) + pet.art[1] + RESET + DIM + `  ${species.name}` + RESET,
    fg(color) + pet.art[2] + RESET + fg(244) + `  ${pet.bubble}` + RESET,
  ];
}

function printBanner(): void {
  for (const line of petBlock('idle')) console.log('  ' + line);
}

// ---------------------------------------------------------------------------
// Subcommands
// ---------------------------------------------------------------------------

function cmdHelp(): void {
  console.log('');
  printBanner();
  console.log(`
  clawde ${version()} — a pixel-art cat for your Claude Code terminal

  USAGE
    clawde <command>

  COMMANDS
    install            Wire clawde into Claude Code (~/.claude/settings.json)
    uninstall          Remove clawde's hooks from Claude Code
    hatch              Hatch / show your cat
        --reroll       Re-roll into a different cat
        --species <id> Force a specific cat
        --wild         Forget the chosen cat, use the deterministic one
    list               List every cat
    show [mood]        Preview the cat as ASCII (all moods, or one)
    test [mood]        Live-preview the pixel cat in this terminal
    pet                Pet the cat by hand
    feed               Feed the cat by hand
    on | off           Turn the main-screen overlay on or off
    doctor             Diagnose the environment
    help               Show this help

  Once installed, the pet appears on its own — it reacts to what Claude Code
  is doing via hooks. Restart Claude Code after installing.
`);
}

function cmdHatch(args: string[]): void {
  const config = loadConfig();

  if (args.includes('--wild')) {
    config.species = null;
    saveConfig(config);
  } else if (args.includes('--reroll')) {
    config.rerolls += 1;
    const rolled = deriveHatch(config);
    config.species = rolled.species.id;
    config.shiny = rolled.shiny;
    saveConfig(config);
  } else {
    const idx = args.indexOf('--species');
    if (idx >= 0 && args[idx + 1]) {
      const forced = findSpecies(args[idx + 1]);
      if (!forced) {
        console.error(`  unknown species: ${args[idx + 1]}`);
        console.error(`  try: ${SPECIES.map((s) => s.id).join(', ')}`);
        process.exitCode = 1;
        return;
      }
      config.species = forced.id;
      saveConfig(config);
    } else if (config.species === null) {
      // First hatch — commit the deterministic roll.
      const rolled = deriveHatch(config);
      config.species = rolled.species.id;
      config.shiny = rolled.shiny;
      saveConfig(config);
    }
  }

  const { species, shiny } = resolveSpecies(config);
  console.log('');
  for (const line of petBlock('done')) console.log('  ' + line);
  console.log('');
  console.log(
    `  ${species.name}` +
      `  ${DIM}[${species.rarity}]${RESET}` +
      (shiny ? `  ${fg(220)}* shiny *${RESET}` : ''),
  );
  console.log('');
}

function cmdList(): void {
  const face = renderPet('idle', 0).art[1];
  console.log('\n  cats:\n');
  for (const species of SPECIES) {
    const tag = `${species.name}  ${DIM}[${species.rarity}]${RESET}`;
    console.log(`    ${fg(species.color)}${face}${RESET}  ${tag}`);
  }
  console.log('');
}

function cmdShow(args: string[]): void {
  console.log('');
  for (const mood of moodsFromArgs(args)) {
    console.log(`  ${DIM}${mood}${RESET}`);
    for (const line of petBlock(mood)) console.log('  ' + line);
    console.log('');
  }
}

/** Print a speech bubble with the ASCII cat beneath it. */
function printBubbleWithCat(text: string, mood: Mood): void {
  console.log('');
  for (const line of speechBubble(text)) console.log('   ' + line);
  console.log('    \\');
  for (const line of petBlock(mood)) console.log('  ' + line);
  console.log('');
}

const PET_REACTIONS = [
  '*purrs loudly*',
  'mrrp~ <3',
  '*leans into your hand*',
  '*happy tail flick*',
  '*headbutts your cursor*',
];

const FEED_REACTIONS = [
  '*munch munch*',
  '*nom nom*  purr~',
  '*licks the bowl clean*',
  'mrow! thank you!',
];

function pick(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

/** Apply one unit of hand-care: bump a counter, react, celebrate a level-up. */
function careByHand(
  field: 'affection' | 'meals',
  reactions: string[],
  verb: string,
): void {
  const config = loadConfig();
  config[field] += 1;
  const leveled = checkLevelUp(config);
  saveConfig(config);

  let msg = `${pick(reactions)}  (${verb} ${config[field]}x)`;
  if (leveled !== null) msg += `  —  level ${leveled}!`;
  printBubbleWithCat(msg, leveled !== null ? 'celebrating' : 'done');
}

/** Pet the cat by hand. */
function cmdPet(): void {
  careByHand('affection', PET_REACTIONS, 'petted');
}

/** Feed the cat by hand. */
function cmdFeed(): void {
  careByHand('meals', FEED_REACTIONS, 'fed');
}

function cmdInstall(): void {
  const result = install();
  console.log('');
  if (result.added.length > 0) {
    console.log(`  installed hooks: ${result.added.join(', ')}`);
  }
  if (result.skipped.length > 0) {
    console.log(`  already present: ${result.skipped.join(', ')}`);
  }
  console.log(`  settings file:   ${CLAUDE_SETTINGS}`);
  console.log(`  (a .clawde-backup copy was saved next to it)`);
  console.log('');
  console.log('  clawde does NOT touch your statusLine config.');
  console.log('  Restart Claude Code, then run a prompt to see your pet.');
  console.log('');
}

function cmdUninstall(): void {
  const result = uninstall();
  console.log('');
  console.log(`  removed ${result.removed} clawde hook(s) from settings.json`);
  console.log('');
}

function cmdToggle(on: boolean): void {
  const config = loadConfig();
  config.overlay = on;
  saveConfig(config);
  console.log(`  overlay ${on ? 'enabled' : 'disabled'}`);
}

function cmdDoctor(): void {
  console.log('\n  clawde doctor\n');

  const node = process.versions.node;
  console.log(`    node            ${node}`);
  console.log(`    platform        ${process.platform}`);
  console.log(`    terminal        ${process.env.TERM_PROGRAM ?? 'unknown'}`);

  const tty = discoverTTYPath();
  console.log(`    tty device      ${tty ?? 'NOT FOUND (overlay disabled)'}`);

  let hooksInstalled = false;
  try {
    const raw = fs.readFileSync(CLAUDE_SETTINGS, 'utf8');
    hooksInstalled = raw.includes('clawde') && raw.includes('hook');
  } catch {
    hooksInstalled = false;
  }
  console.log(
    `    hooks           ${hooksInstalled ? 'installed' : 'NOT installed (run: clawde install)'}`,
  );

  let daemons = 0;
  try {
    daemons = fs
      .readdirSync(SESSIONS_DIR)
      .filter((f) => f.endsWith('.pid')).length;
  } catch {
    daemons = 0;
  }
  console.log(`    daemons running ${daemons}`);

  const config = loadConfig();
  const { species, shiny } = resolveSpecies(config);
  console.log(
    `    cat             ${species.name} [${species.rarity}]${shiny ? ' shiny' : ''}`,
  );
  console.log(
    `    care            level ${config.level} · ${config.affection} pets · ${config.meals} meals`,
  );
  console.log(`    overlay         ${config.overlay ? 'on' : 'off'}`);
  console.log(`    data dir        ${CLAWDE_DIR}`);
  console.log('');
}

/**
 * Live-preview the pixel pet in the current terminal so it can be screenshot
 * without a full Claude Code session. Cycles moods until Ctrl+C.
 */
function cmdTest(args: string[]): void {
  const ttyPath = process.stdout.isTTY
    ? '/dev/tty'
    : discoverTTYPath() ?? '';
  const channel = ttyPath ? openTTY(ttyPath) : null;
  if (!channel) {
    console.error('  no TTY available — run `clawde test` directly in a terminal');
    process.exitCode = 1;
    return;
  }

  const cols = process.stdout.columns ?? 80;
  const rows = process.stdout.rows ?? 24;
  const col = Math.max(1, cols - PET_COLS - 2);
  const row = Math.max(1, rows - PET_ROWS - 3);

  const { species } = resolveSpecies(loadConfig());
  const moods = moodsFromArgs(args);

  const renderer = new KittyRenderer(channel);

  console.log(`\n  clawde test — ${species.name}, bottom-right of this terminal.`);
  console.log('  cycling moods every 3s · press Ctrl+C to stop\n');

  const cleanup = (): void => {
    renderer.clear();
    deleteAllImages(channel);
    channel.close();
    process.stdout.write('\n');
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  let moodIdx = 0;
  const draw = (): void => {
    const mood = moods[moodIdx % moods.length];
    renderer.renderFrame(petPng(species.id, mood), row, col);
    process.stdout.write(`  mood: ${mood}        \r`);
    moodIdx += 1;
  };
  draw();
  if (moods.length > 1) setInterval(draw, 3000);
}

/** Internal: produce one status-line string from Claude Code's JSON stdin. */
async function cmdStatusline(): Promise<void> {
  let sessionId = 'default';
  try {
    const raw = await readStdin(800);
    if (raw.trim()) {
      const payload = JSON.parse(raw);
      if (payload.session_id) sessionId = String(payload.session_id);
    }
  } catch {
    // fall through with defaults
  }

  const config = loadConfig();
  const { species, color } = resolveSpecies(config);
  const mood = displayMood(readState(sessionId), config);
  const frame = Math.floor(Date.now() / 460) % 2;
  process.stdout.write(renderStatusline(species, color, mood, frame));
}

// ---------------------------------------------------------------------------
// Dispatch
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);

  switch (command) {
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      cmdHelp();
      break;

    case 'version':
    case '--version':
    case '-v':
      console.log(version());
      break;

    case 'install':
      cmdInstall();
      break;
    case 'uninstall':
      cmdUninstall();
      break;
    case 'hatch':
      cmdHatch(args);
      break;
    case 'list':
      cmdList();
      break;
    case 'show':
      cmdShow(args);
      break;
    case 'test':
      cmdTest(args);
      break;
    case 'pet':
      cmdPet();
      break;
    case 'feed':
      cmdFeed();
      break;
    case 'on':
      cmdToggle(true);
      break;
    case 'off':
      cmdToggle(false);
      break;
    case 'doctor':
      cmdDoctor();
      break;

    // Internal commands, invoked by Claude Code / the daemon.
    case 'hook':
      await runHook();
      break;
    case 'statusline':
      await cmdStatusline();
      break;
    case 'daemon': {
      const sid = argValue(args, '--session') ?? 'default';
      const tty = argValue(args, '--tty');
      runDaemon(sid, tty);
      break;
    }

    default:
      console.error(`  unknown command: ${command}`);
      console.error('  run "clawde help" for usage');
      process.exitCode = 1;
  }
}

function argValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : undefined;
}

main().catch((err) => {
  // Hooks must never crash Claude Code — swallow and exit cleanly.
  try {
    fs.appendFileSync(
      path.join(CLAWDE_DIR, 'clawde.log'),
      `[${new Date().toISOString()}] cli error: ${String(err)}\n`,
    );
  } catch {
    // nothing else we can do
  }
  process.exit(0);
});
