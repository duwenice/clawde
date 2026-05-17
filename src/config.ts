/**
 * Loading, saving, and resolving clawde's global configuration.
 */

import * as fs from 'node:fs';
import * as crypto from 'node:crypto';
import { CONFIG_FILE, ensureDirs } from './paths';
import { Config, Species } from './types';
import { SHINY_COLOR, deriveHatch, findSpecies } from './species';

function freshSalt(): string {
  return crypto.randomBytes(8).toString('hex');
}

function defaults(): Config {
  return {
    species: null,
    shiny: false,
    rerolls: 0,
    salt: freshSalt(),
    overlay: true,
    anchorX: 0.62,
    affection: 0,
    meals: 0,
    level: 0,
    celebrateUntil: 0,
  };
}

/**
 * Load config, creating it (and a stable salt) on first run so that
 * deterministic hatching stays consistent across invocations.
 */
export function loadConfig(): Config {
  let raw: Partial<Config> | null = null;
  try {
    raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) as Partial<Config>;
  } catch {
    raw = null;
  }

  if (!raw) {
    const created = defaults();
    saveConfig(created);
    return created;
  }

  const config: Config = { ...defaults(), ...raw };
  if (!raw.salt) {
    config.salt = freshSalt();
    saveConfig(config);
  }
  return config;
}

export function saveConfig(config: Config): void {
  ensureDirs();
  fs.writeFileSync(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`);
}

/**
 * Resolve which species + color to render: an explicitly hatched species if
 * one is set, otherwise the deterministically derived one.
 */
export function resolveSpecies(config: Config): {
  species: Species;
  color: number;
  shiny: boolean;
} {
  if (config.species) {
    const chosen = findSpecies(config.species);
    if (chosen) {
      return {
        species: chosen,
        color: config.shiny ? SHINY_COLOR : chosen.color,
        shiny: config.shiny,
      };
    }
  }

  const derived = deriveHatch(config);
  return {
    species: derived.species,
    color: derived.shiny ? SHINY_COLOR : derived.species.color,
    shiny: derived.shiny,
  };
}
