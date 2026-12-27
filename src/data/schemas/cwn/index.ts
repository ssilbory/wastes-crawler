import { z } from 'zod';
import {
  CwnBackgroundSchema,
  CwnFocusSchema,
  CwnSkillSchema,
  EdgeSchema,
  GearBudgetSchema,
} from './character.ts';
import {
  ChromeSyndromeSchema,
  ComplicationSchema,
  CyberwareSchema,
  InstallTierSchema,
} from './cyber.ts';
import { DroneFittingSchema, DroneSchema } from './drones.ts';
import { CyberModSchema, DroneModSchema, GearModSchema } from './mods.ts';
import { CwnArmorSchema, CwnGearSchema, CwnWeaponSchema } from './equipment.ts';
import { VehicleFittingSchema, VehicleModSchema, VehicleSchema } from './vehicles.ts';
import {
  CyberdeckSchema,
  DemonSchema,
  NetworkServerSchema,
  ProgramSubjectSchema,
  ProgramVerbSchema,
  WatchdogSchema,
} from './hacking.ts';
import {
  ArtPointsSchema,
  GracedArtSchema,
  OvercastSchema,
  SpellSchema,
  SpiritFormSchema,
  SpiritPowerSchema,
} from './magic.ts';
import { NpcSchema } from './npcs.ts';

/** Every data/cwn-srd file and its schema; generated from vendor/cwn-srd/ by pnpm srd:extract. */
export const CwnSchemas = {
  skills: z.array(CwnSkillSchema).min(1),
  edges: z.array(EdgeSchema).min(1),
  foci: z.array(CwnFocusSchema).min(1),
  backgrounds: z.array(CwnBackgroundSchema).min(1),
  'gear-budgets': z.array(GearBudgetSchema).length(10),
  armor: z.array(CwnArmorSchema).min(1),
  'armor-mods': z.array(GearModSchema).min(1),
  weapons: z.array(CwnWeaponSchema).min(1),
  'weapon-mods': z.array(GearModSchema).min(1),
  gear: z.array(CwnGearSchema).min(1),
  cyberware: z.array(CyberwareSchema).min(1),
  'cyberware-mods': z.array(CyberModSchema).min(1),
  'install-tiers': z.array(InstallTierSchema).length(5),
  complications: z.array(ComplicationSchema).length(12),
  'chrome-syndromes': z.array(ChromeSyndromeSchema).min(1),
  drones: z.array(DroneSchema).min(1),
  'drone-fittings': z.array(DroneFittingSchema).min(1),
  'drone-mods': z.array(DroneModSchema).min(1),
  vehicles: z.array(VehicleSchema).min(1),
  'vehicle-fittings': z.array(VehicleFittingSchema).min(1),
  'vehicle-mods': z.array(VehicleModSchema).min(1),
  cyberdecks: z.array(CyberdeckSchema).min(1),
  'program-subjects': z.array(ProgramSubjectSchema).min(1),
  'program-verbs': z.array(ProgramVerbSchema).min(1),
  demons: z.array(DemonSchema).min(1),
  watchdogs: z.array(WatchdogSchema).min(1),
  servers: z.array(NetworkServerSchema).min(1),
  npcs: z.array(NpcSchema).min(1),
  spells: z.array(SpellSchema).min(1),
  overcasting: z.array(OvercastSchema).length(6),
  'spirit-forms': z.array(SpiritFormSchema).length(6),
  'spirit-powers': z.array(SpiritPowerSchema).min(1),
  'graced-arts': z.array(GracedArtSchema).min(1),
  'art-points': z.array(ArtPointsSchema).length(10),
};

export type CwnFile = keyof typeof CwnSchemas;
export type CwnData = { [K in CwnFile]: z.infer<(typeof CwnSchemas)[K]> };

export * from './character.ts';
export * from './common.ts';
export * from './cyber.ts';
export * from './cyber-rules.ts';
export * from './drones.ts';
export * from './mods.ts';
export * from './mod-rules.ts';
export * from './equipment.ts';
export * from './npcs.ts';
export * from './operator.ts';
export * from './vehicles.ts';
export * from './hacking.ts';
export * from './magic.ts';
export * from './magic-rules.ts';
export * from './magic-items.ts';
export * from './races.ts';
export * from './creatures.ts';
export * from './networks.ts';
export * from './crawl.ts';
export * from './ladder.ts';
export * from './jobs.ts';
export * from './passengers.ts';
export * from './vehicle-rules.ts';
export * from './wastes.ts';
export * from './wastes-away.ts';
export * from './wastes-stash.ts';
export * from './wastes-net.ts';
export * from './wastes-content.ts';
export * from './wastes-camp.ts';
export * from './wastes-mods.ts';
export * from './hideouts.ts';
export * from './fleet.ts';
export * from './figures.ts';
export * from './grounds.ts';
export * from './roles.ts';
