import {
  loadCwnSrd,
  loadChromeFigures,
  loadCyberRules,
  loadDroneRules,
  loadFightGrounds,
  loadFoeRoles,
  loadMagicRules,
  loadModRules,
  loadVehicleRules,
  loadCrawl,
  loadJobs,
  loadLadder,
  loadNetworks,
  loadStarterCrew,
  loadWastes,
  withHouseMagic,
} from '../../data/cwn.ts';
import type { ChromeRules } from '../../game/cwn/evaluate.ts';
import { programs } from '../../game/cwn/wastes/codesmith.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Attribute } from '../../data/schemas/index.ts';

/** The Chrome Wastes SRD data, parsed once. */
export const cwn = withHouseMagic(loadCwnSrd(), loadMagicRules());
/** The authored cyber rules (data/content/chrome/cyber-rules.json). */
export const cyberRules = loadCyberRules();
/** Every authored Chrome Wastes rule creation and the sheet read. */
export const chromeRules: ChromeRules = {
  cyber: cyberRules,
  drones: loadDroneRules(),
  vehicles: loadVehicleRules(),
  magic: loadMagicRules(),
  mods: loadModRules(),
  grounds: loadFightGrounds(),
  roles: loadFoeRoles(),
};

export const ATTRIBUTE_NAMES: Record<Attribute, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

// CWN SRD 1.1.0, Attributes.
export const attributeHelp: Record<Attribute, string> = {
  str: 'Physical strength, melee combat, and carrying gear.',
  dex: 'Speed, evasion, manual dexterity, and combat initiative.',
  con: 'Hardiness, enduring injury, and tolerating cyberware.',
  int: 'Memory, reasoning, technical skills, and education.',
  wis: 'Noticing things, judging situations, and intuition.',
  cha: 'Commanding attention, charming others, and being taken seriously.',
};

export const skillName = (id: string) => cwn.skills.find((s) => s.id === id)?.name ?? id;
export const edgeName = (id: string) => cwn.edges.find((e) => e.id === id)?.name ?? id;
export const focusName = (id: string) => cwn.foci.find((f) => f.id === id)?.name ?? id;
/** A background's name, or a race's (8f1). */
export const backgroundName = (id: string | null) =>
  [...cwn.backgrounds, ...chromeRules.magic.races].find((b) => b.id === id)?.name ?? id ?? '';
/** What each race's trait does, in a line (docs/rules-adaptation.md, Chrome Wastes races). */
export const TRAIT_TEXT: Record<string, string> = {
  ferocity: 'Ferocity: +1 damage and Shock with melee and unarmed attacks',
  'fast-healing': 'Fast healing: twice the level healed each night',
  'keen-senses': "Keen senses: +1 to Notice, and to the crew's spotting",
  'iron-body': 'Iron body: +1 maximum System Strain',
  'small-target': 'Small target: +1 ranged AC',
};
export const signed = (n: number) => (n >= 0 ? `+${n}` : String(n));
export { dollars } from '../../render/money-text.ts';

/** The Chrome Wastes world's content: maps, foes, travel, fuel, money. */
export const wastes = loadWastes();
export const crawlContent = loadCrawl();
export const ladderContent = loadLadder();
/** How everyone in a fight on foot is drawn (data/content/chrome/figures.json). */
export const figures = loadChromeFigures();
export const networkContent = loadNetworks();
/** The shipped starter crew (data/content/chrome/starter-crew.json). */
export const starterCrew = loadStarterCrew();

/** Everything the wastes game reads: the SRD, the rules, and the authored content. */
export const wastesCtx: WastesContext = {
  data: cwn,
  rules: chromeRules,
  content: wastes,
  crawl: crawlContent,
  ladder: ladderContent,
  jobs: loadJobs(),
  networks: networkContent,
};

const code = programs(wastesCtx);
export const programName = (id: string) => code.find((p) => p.id === id)?.name ?? id;
