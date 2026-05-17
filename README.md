# clawde 🐾

A pixel-art cat that lives in your **Claude Code** terminal and reacts to
what Claude is doing — it paces while Claude works, meows when a task
finishes, sits up when Claude needs you, and curls up to sleep when things
go quiet. Look after it as you code and it levels up.

```
   ╭───────────────────────────╮
   │  a cat in your terminal,  │
   │  powered by Claude Code   │
   ╰───────────────────────────╯
```

## Background

Claude Code's leaked source code (March 2026) revealed a hidden `/buddy`
command — a Tamagotchi-style terminal pet — that never shipped in a public
release. `clawde` is an independent, fully-local re-creation of that idea,
built entirely on Claude Code's public **hooks** API: no binary patching, no
third-party background app, no network calls.

## Requirements

- **Node.js ≥ 18**
- A terminal that supports the **Kitty graphics protocol** — clawde is
  developed against [Ghostty](https://ghostty.org); Kitty and WezTerm should
  also work. The cat is a real image, not text. Run `clawde doctor` to check.

## Install

```bash
git clone <this-repo> clawde
cd clawde
npm install
npm run build
npm link            # puts the `clawde` command on your PATH

clawde install      # adds clawde's hooks to ~/.claude/settings.json
```

Then **restart Claude Code**. Run a prompt and the cat appears, bottom-right.

`clawde install` only adds `hooks` entries — it never touches your
`statusLine` or any other setting, and it backs the file up first
(`settings.json.clawde-backup`).

## Usage

```
clawde hatch            hatch / show your cat
    --reroll            re-roll into a different cat
    --species <id>      force a specific cat
    --wild              forget the chosen cat, use the deterministic one
clawde list             list every cat
clawde test [mood]      live-preview the pixel cat in this terminal
clawde pet              pet the cat by hand
clawde feed             feed the cat by hand
clawde on | off         toggle the main-screen overlay
clawde doctor           diagnose the environment
clawde uninstall        remove clawde's hooks
```

## Cats

Six cats, each a different coat. Which one you hatch is **deterministic** —
derived from a hash of your machine identity, in the spirit of `/buddy` — so
you always get the same cat (use `--reroll` to change it). There is a 1-in-50
chance of a shiny.

`ginger · shadow · smoke · siamese · cloud · sphynx`

## Moods

The cat's pose is driven by Claude Code hook events:

| Mood        | Trigger                              | Pose          |
|-------------|--------------------------------------|---------------|
| `working`   | a prompt, or a tool runs             | walking       |
| `done`      | Claude stops                         | meowing       |
| `waiting`   | Claude needs your input              | sitting up    |
| `idle`      | quiet for a bit                      | resting       |
| `sleeping`  | quiet for a long while               | curled asleep |
| `celebrating` | a care level-up                   | stretching    |

## Care & levels

Every message you send Claude looks after the cat — a coin flip counts it as
a pet or a meal. Enough care levels the cat up, and it does a little stretch
on screen to celebrate. You can also `clawde pet` / `clawde feed` by hand.
`clawde doctor` shows the current level and totals.

## How it works

```
Claude Code ──hook event──▶ `clawde hook`
                                 │  writes ~/.clawde/sessions/<id>.json
                                 │  spawns (once) a detached daemon
                                 ▼
                          `clawde daemon`
                                 │  draws the cat via the Kitty graphics
                                 │  protocol, straight to the TTY device
                                 ▼
                          bottom-right of your terminal
```

- The cat is drawn as an **image** via the Kitty graphics protocol. A placed
  image can be deleted by id — even after the terminal has scrolled — so the
  cat never smears into the scrollback the way positioned text would. The
  TTY device is found by walking the process tree (a technique adapted from
  the open-source [`claude-pet`](https://github.com/andywxy1/claude-pet)).
- State lives in `~/.clawde/`; each Claude Code window keeps its own cat.
- The daemon redraws only when something changes, so a calm cat never
  flickers.

Toggle it off any time with `clawde off`.

## Roadmap

- Flicker-free frame animation (pre-loading frames into the terminal).
- Per-species body shapes and more poses.
- Light-terminal theming.

## Credits

- Cat sprites: **Pet Cats Pack** by [LuizMelo](https://luizmelo.itch.io/pet-cat-pack),
  released under CC0. Bundled in `assets/cats/`.
- Main-screen rendering technique adapted from
  [`claude-pet`](https://github.com/andywxy1/claude-pet).

## License

MIT — see [LICENSE](LICENSE). Bundled cat art is CC0 (see
`assets/cats/LICENSE-PetCatsPack.txt`).

Not affiliated with Anthropic. "Claude" and "Claude Code" are trademarks of
Anthropic.
