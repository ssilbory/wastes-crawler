import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { CwnSchemas } from '../../src/data/schemas/cwn/index.ts';
import { SrdSchemas, type SrdData } from '../../src/data/schemas/index.ts';
import { cwnCrossReferenceErrors, extractCwn } from './cwn/index.ts';
import { CwnErratumSchema, CwnText } from './cwn/text.ts';
import { extractClasses, extractDualCasting } from './extractors/classes.ts';
import {
  extractArmor,
  extractGear,
  extractGearBundles,
  extractWeapons,
  extractWeaponTraits,
} from './extractors/equipment.ts';
import { extractArts, extractSpells } from './extractors/magic.ts';
import { extractFactionAssets } from './extractors/factions.ts';
import { extractMonsters } from './extractors/monsters.ts';
import { extractFoci, extractSkills } from './extractors/skills-foci.ts';
import { duplicateIdErrors, emit } from './output.ts';
import { ErratumSchema, SrdReader } from './reader.ts';
import { crossReferenceErrors } from './validate.ts';

const ROOT = join(import.meta.dirname, '../..');
const check = process.argv.includes('--check');

// Worlds Without Number: vendor/wwn-srd/ to data/srd/.
const errata = z
  .array(ErratumSchema)
  .parse(JSON.parse(readFileSync(join(import.meta.dirname, 'errata.json'), 'utf8')));
const reader = new SrdReader(join(ROOT, 'vendor/wwn-srd'), errata);

const traits = extractWeaponTraits(reader);
const classes = extractClasses(reader);
const raw: SrdData = {
  skills: extractSkills(reader),
  foci: extractFoci(reader),
  classes: classes.classes,
  progressions: classes.progressions,
  'casting-progressions': [...classes.casting, extractDualCasting(reader)],
  'weapon-traits': traits,
  weapons: extractWeapons(reader, traits),
  armor: extractArmor(reader),
  gear: extractGear(reader),
  'gear-bundles': extractGearBundles(reader),
  spells: extractSpells(reader),
  arts: extractArts(reader),
  monsters: extractMonsters(reader),
  'faction-assets': extractFactionAssets(reader),
};
const problems = reader
  .unusedErrata()
  .map((e) => `unused erratum for ${e.file}: "${e.find}"`)
  .concat(crossReferenceErrors(raw));
emit('data/srd', join(ROOT, 'data/srd'), SrdSchemas, raw, problems, check);

// Cities Without Number: vendor/cwn-srd/ to data/cwn-srd/ (Chrome Wastes).
const cwnErrata = z
  .array(CwnErratumSchema)
  .parse(JSON.parse(readFileSync(join(import.meta.dirname, 'cwn/errata.json'), 'utf8')));
const cwn = extractCwn(
  CwnText.read(join(ROOT, 'vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt'), cwnErrata),
);
emit(
  'data/cwn-srd',
  join(ROOT, 'data/cwn-srd'),
  CwnSchemas,
  cwn,
  [...duplicateIdErrors(cwn), ...cwnCrossReferenceErrors(cwn)],
  check,
);
