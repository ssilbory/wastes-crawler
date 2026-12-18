// The crew's mods in words (docs/rules-adaptation.md, Chrome Wastes: Gear mods, Mod upkeep;
// vendor/cwn-srd/ 2.8.3): what's fitted to each thing and whether it works, who keeps up what,
// and what a mod takes to build. Pure.
import type { CampPlan, CwnData, FittedMod, WastesWorld } from '../data/schemas/cwn/index.ts';
import type { GearKind } from '../game/cwn/gear-mods.ts';
import { lapsed, stopped } from '../game/cwn/mod-effects.ts';
import { atCamp, type GearOffer } from '../game/cwn/wastes/gear-build.ts';
import { needsText } from '../game/cwn/wastes/mod-crew.ts';
import { crewGear, type GearLine } from '../game/cwn/wastes/modded-gear.ts';
import { upkeepPlan, type UpkeepMod } from '../game/cwn/wastes/mod-upkeep.ts';
import { present } from '../game/cwn/wastes/party.ts';
import { stripNight } from '../game/cwn/wastes/strip.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { ITEM_FAILS_AFTER_DAYS } from '../rules/cwn/mods.ts';
import { dollars } from './money-text.ts';

const LISTS = {
  weapon: 'weapon-mods',
  armor: 'armor-mods',
  drone: 'drone-mods',
  cyber: 'cyberware-mods',
} as const satisfies Record<GearKind, keyof CwnData>;

export function modName(data: CwnData, kind: GearKind, id: string): string {
  const list: readonly { id: string; name: string }[] = data[LISTS[kind]];
  return list.find((m) => m.id === id)?.name ?? id;
}

/** " (Customized, Heavy Sabot lapsed)", after an item's name; nothing without mods. */
export function modSuffix(data: CwnData, kind: GearKind, mods: readonly FittedMod[] = []): string {
  if (mods.length === 0) return '';
  const names = mods.map((m) => modName(data, kind, m.id) + (lapsed(m) ? ' lapsed' : ''));
  const end = stopped(mods) ? '; stopped by a week without upkeep' : '';
  return ` (${names.join(', ')}${end})`;
}

/** "Ana: Rifle (Customized)", for choosing what to work on. */
export const gearText = (data: CwnData, g: GearLine): string =>
  `${g.owner}: ${g.target.item.name}${modSuffix(data, g.target.kind, g.target.mods)}`;

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/** What a mod needs, costs, and takes: at camp in nights, at a workshop in days with the rent. */
export function offerText(kind: GearKind, o: GearOffer): string {
  return [
    needsText(o.mod.needs),
    dollars(o.dollars),
    `${o.components} components`,
    atCamp(kind) ? `${o.days} nights, half with a helper` : `${days(o.days)}, rent included`,
  ].join(' · ');
}

/** The gear of the group being played. */
export function gearHere(ctx: WastesContext, w: WastesWorld): GearLine[] {
  const here = present(w).map((o) => o.id);
  return crewGear(ctx, w).filter((g) => here.includes(g.place.owner));
}

/** What stripping a mod in the wild brings: a night at camp, with who keeps watch. Null at a site. */
export function stripNote(
  ctx: WastesContext,
  w: WastesWorld,
  /** A camp plan not confirmed yet; the last or the suggested one if not given. */
  plan?: CampPlan,
): string | null {
  const night = stripNight(ctx, w, plan);
  if (!night) return null;
  const watch = w.crew.filter((o) => night[o.id] === 'watch').map((o) => o.name);
  const who =
    watch.length === 0
      ? 'no one keeps'
      : `${watch.join(' and ')} keep${watch.length > 1 ? '' : 's'}`;
  return `Stripping a mod out here takes the day, then a night at camp. Foes may come: ${who} watch.`;
}

export interface UpkeepRow {
  label: string;
  state: string;
  /** Not working now, or about to stop. */
  bad: boolean;
}

function stateOf(w: WastesWorld, m: UpkeepMod): string {
  const tech = w.crew.find((o) => o.id === m.tech)?.name;
  const out = m.days >= ITEM_FAILS_AFTER_DAYS ? `has stopped ${m.on}` : 'lapsed';
  if (tech) return m.days > 0 ? `${out}; ${tech} gets to it tonight` : `kept up by ${tech}`;
  return m.days > 0
    ? `${out}, ${days(m.days)} without upkeep`
    : 'no one to keep it up: lapses tonight';
}

/** The techs' room for mods, and every mod that needs upkeep with its state, oldest first. */
export function upkeepView(
  ctx: WastesContext,
  w: WastesWorld,
): { techs: string[]; rows: UpkeepRow[] } {
  const plan = upkeepPlan(ctx, w);
  return {
    techs: plan.techs.map((t) => `${t.name}: ${t.used} of ${t.capacity}`),
    rows: plan.mods.map((m) => ({
      label: `${m.name} on ${m.on}`,
      state: stateOf(w, m),
      bad: m.days > 0 || m.tech === null,
    })),
  };
}
