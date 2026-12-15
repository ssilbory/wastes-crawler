import type { CwnData } from '../../../src/data/schemas/cwn/index.ts';
import {
  extractCwnBackgrounds,
  extractCwnFoci,
  extractCwnSkills,
  extractEdges,
  extractGearBudgets,
} from './character.ts';
import {
  extractChromeSyndromes,
  extractComplications,
  extractCyberware,
  extractInstallTiers,
} from './cyber.ts';
import { extractDroneFittings, extractDrones } from './drones.ts';
import { extractCwnArmor, extractCwnGear, extractCwnWeapons } from './gear.ts';
import {
  extractCyberdecks,
  extractDemons,
  extractProgramSubjects,
  extractProgramVerbs,
  extractServers,
  extractWatchdogs,
} from './hacking.ts';
import {
  extractArtPoints,
  extractGracedArts,
  extractOvercasting,
  extractSpells,
  extractSpiritForms,
  extractSpiritPowers,
} from './magic.ts';
import { extractArmorMods, extractCyberMods, extractDroneMods, extractWeaponMods } from './mods.ts';
import { extractNpcs } from './npcs.ts';
import { extractVehicleFittings, extractVehicleMods, extractVehicles } from './vehicles.ts';
import type { CwnText } from './text.ts';

/** Every data/cwn-srd file, before schema validation. */
export function extractCwn(text: CwnText): CwnData {
  const skills = extractCwnSkills(text);
  return {
    skills,
    edges: extractEdges(text),
    foci: extractCwnFoci(text),
    backgrounds: extractCwnBackgrounds(
      text,
      skills.map((s) => s.name),
    ),
    'gear-budgets': extractGearBudgets(text),
    armor: extractCwnArmor(text),
    'armor-mods': extractArmorMods(text),
    weapons: extractCwnWeapons(text),
    'weapon-mods': extractWeaponMods(text),
    gear: extractCwnGear(text),
    cyberware: extractCyberware(text),
    'cyberware-mods': extractCyberMods(text),
    'install-tiers': extractInstallTiers(text),
    complications: extractComplications(text),
    'chrome-syndromes': extractChromeSyndromes(text),
    drones: extractDrones(text),
    'drone-fittings': extractDroneFittings(text),
    'drone-mods': extractDroneMods(text),
    vehicles: extractVehicles(text),
    'vehicle-fittings': extractVehicleFittings(text),
    'vehicle-mods': extractVehicleMods(text),
    npcs: extractNpcs(text),
    cyberdecks: extractCyberdecks(text),
    'program-subjects': extractProgramSubjects(text),
    'program-verbs': extractProgramVerbs(text),
    demons: extractDemons(text),
    watchdogs: extractWatchdogs(text),
    servers: extractServers(text),
    spells: extractSpells(text),
    overcasting: extractOvercasting(text),
    'spirit-forms': extractSpiritForms(text),
    'spirit-powers': extractSpiritPowers(text),
    'graced-arts': extractGracedArts(text),
    'art-points': extractArtPoints(text),
  };
}

/** Skill and focus references that don't resolve. */
export function cwnCrossReferenceErrors(data: CwnData): string[] {
  const skills = new Set(data.skills.map((s) => s.id));
  const foci = new Set(data.foci.map((f) => f.id));
  const errors: string[] = [];
  const check = (where: string, entry: { kind: string; skill?: string; skills?: string[] }) => {
    for (const s of entry.skill !== undefined ? [entry.skill] : (entry.skills ?? [])) {
      if (!skills.has(s)) errors.push(`${where}: unknown skill ${s}`);
    }
  };
  for (const e of data.edges) {
    e.bonusSkills.forEach((b) => check(`edges/${e.id}`, b));
    if (e.grantsFocus && !foci.has(e.grantsFocus.id)) {
      errors.push(`edges/${e.id}: unknown focus ${e.grantsFocus.id}`);
    }
  }
  for (const f of data.foci) f.bonusSkills.forEach((b) => check(`foci/${f.id}`, b));
  for (const b of data.backgrounds) {
    for (const entry of [b.freeSkill, ...b.growth, ...b.learning])
      check(`backgrounds/${b.id}`, entry);
  }
  return errors;
}
