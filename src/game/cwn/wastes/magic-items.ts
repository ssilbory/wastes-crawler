// Magic items and grimoires in the wastes (vendor/cwn-srd/ 6.4.1 identifying, 6.4.2 linking), with
// Sam's calls in docs/rules-adaptation.md (Chrome Wastes magic items): found in loot, rarer near the
// city, and only in games with magic on; grimoires teach a spell over four shifts of study; a
// linked mage recharges a wand with a point of the day's Effort.
import type { Finds, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { roll } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { isMage, learnableSpells } from '../magic.ts';
import { isSummoner } from '../summoning.ts';
import { isGraced } from '../graced.ts';
import { itemOf } from './links.ts';
import { without } from './losses.ts';
import { cureInfection, passSteps, turnedBefore } from './infection.ts';
import { effortLeft, strainRoom } from './magic.ts';
import { summonEffortLeft } from './spirits.ts';
import { member, elsewhere, pack, packs, present } from './party.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';

type Held = WastesWorld['stash']['magic'][number];
const KIND_NAMES = {
  weapon: 'magic weapon',
  armor: 'suit of magic armor',
  wand: 'wand',
  elixir: 'elixir',
  charm: 'charm',
} as const;

/** What the crew calls an item: its name once identified, else what it looks like. */
export function itemLabel(ctx: WastesContext, m: Held): string {
  const item = itemOf(ctx, m.item);
  if (!item) return m.item;
  return m.identified ? item.name : `an unknown ${KIND_NAMES[item.kind]}`;
}

/** A fresh uid for a magic item or grimoire: one past the crew's highest. */
function nextUid(w: WastesWorld, prefix: string): string {
  const all = packs(w)
    .flatMap((p) => [...p.magic, ...p.grimoires])
    .map((m) => Number(m.uid.split('-').at(-1)));
  return `${prefix}-${Math.max(0, ...all) + 1}`;
}

/** Puts an item in the stash: a wand full, known if a seller named it. */
export function stow(ctx: WastesContext, w: WastesWorld, id: string, identified: boolean): Held {
  const item = itemOf(ctx, id);
  const held: Held = {
    uid: nextUid(w, 'magic'),
    item: id,
    identified,
    linked: null,
    charges: item?.kind === 'wand' ? item.charges : null,
  };
  const goods = pack(w);
  goods.magic = [...goods.magic, held];
  return held;
}

/** Puts a grimoire of this spell in the stash. */
export function stowGrimoire(w: WastesWorld, spell: string): void {
  const goods = pack(w);
  goods.grimoires = [...goods.grimoires, { uid: nextUid(w, 'grimoire'), spell, studied: {} }];
}

/** The loot roll's odds here: the richest row the map's markup reaches. */
function lootOdds(ctx: WastesContext, w: WastesWorld): number {
  const markup = ctx.content.maps.find((m) => m.id === w.map)?.markup ?? 0;
  const rows = ctx.rules.magic.treasure.loot.filter((r) => r.markup <= markup);
  return (rows.at(-1) ?? (ctx.rules.magic.treasure.loot[0] as { odds: number })).odds;
}

/** A loot roll's chance of magic, in games with magic on: an item, or a grimoire. */
export function findMagic(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  if (!w.magic || rng.int(1, lootOdds(ctx, w)) !== 1) return null;
  const t = ctx.rules.magic.treasure;
  if (rng.int(1, t.grimoireOdds) === 1) {
    const spells = learnableSpells(ctx.data, ctx.rules);
    const spell = spells[rng.int(0, spells.length - 1)] as (typeof spells)[number];
    stowGrimoire(w, spell.id);
    return `a grimoire of ${spell.name}`;
  }
  const item = t.items[rng.int(0, t.items.length - 1)] as (typeof t.items)[number];
  return itemLabel(ctx, stow(ctx, w, item.id, false));
}

const held = (w: WastesWorld, uid: string) => pack(w).magic.find((m) => m.uid === uid);
/** Changes one of the magic items the group has. */
const change = (goods: Finds, m: Held, to: Partial<Held>) => {
  goods.magic = goods.magic.map((x) => (x === m ? { ...x, ...to } : x));
};
const magical = (o: { edges: readonly string[] }) => isMage(o) || isSummoner(o) || isGraced(o);
const trained = (o: { skills: Readonly<Record<string, number>> }) =>
  (o.skills.cast ?? -1) >= 0 || (o.skills.summon ?? -1) >= 0;

/** Time at the rig: not in a site or an encounter, and the day not spent. */
function timeProblem(ctx: WastesContext, w: WastesWorld, steps: number): string | null {
  if (w.over || w.encounter || w.crawl) return 'not now';
  return w.steps + steps > ctx.content.travel.stepsPerDay ? 'the day is spent: make camp' : null;
}

/** 6.4.1: study by someone with Cast-0 or Summon-0 names an item's powers. */
export function identify(
  ctx: WastesContext,
  w: WastesWorld,
  who: string,
  uid: string,
): string | null {
  const o = member(w, who);
  const m = held(w, uid);
  if (!o || !m) return 'no such item';
  if (m.identified) return 'it’s already known';
  if (!trained(o)) return `${o.name} needs Cast-0 or Summon-0 to identify it`;
  const steps = ctx.rules.magic.treasure.identifySteps;
  const why = timeProblem(ctx, w, steps);
  if (why) return why;
  const goods = pack(w);
  passSteps(ctx, w, steps);
  if (turnedBefore(w, o, 'the study was done')) return null;
  const before = itemLabel(ctx, m);
  change(goods, m, { identified: true });
  addLog(w, `${o.name} studies ${before}: it’s ${itemLabel(ctx, { ...m, identified: true })}.`);
  return null;
}

/**
 * 6.4.2: links an item to an operator, ending any earlier link: a permanent point of System
 * Strain while it lasts, and a point of Mage or Summoner Effort for arcanists. Someone in the
 * crew must know how: a magic Edge, or Cast or Summon.
 */
export function link(ctx: WastesContext, w: WastesWorld, who: string, uid: string): string | null {
  const o = member(w, who);
  const m = held(w, uid);
  if (!o || !m) return 'no such item';
  const item = itemOf(ctx, m.item);
  if (item?.kind === 'elixir') return 'elixirs need no link';
  if (!m.identified) return 'identify it first';
  if (m.linked === who) return `it’s already linked to ${o.name}`;
  if (w.crawl || w.encounter) return 'not now';
  if (!present(w).some((x) => magical(x) || trained(x)))
    return 'no one in the crew knows how to link it';
  if (strainRoom(ctx, w, o) < 1) return `${o.name} can't bear more System Strain`;
  change(pack(w), m, { linked: who });
  // The Effort committed now comes off today's too.
  if (isMage(o)) w.effort = { ...w.effort, [who]: Math.max(0, effortLeft(ctx, w, o) - 1) };
  else if (isSummoner(o))
    w.summonEffort = { ...w.summonEffort, [who]: Math.max(0, summonEffortLeft(ctx, w, o) - 1) };
  addLog(w, `${o.name} links with ${itemLabel(ctx, m)}.`);
  return null;
}

/** 6.4.2: an hour's meditation ends a link; the Effort comes back the next morning. */
export function unlink(ctx: WastesContext, w: WastesWorld, uid: string): string | null {
  const m = held(w, uid);
  if (!m?.linked) return 'it isn’t linked';
  const o = member(w, m.linked);
  change(pack(w), m, { linked: null });
  addLog(w, `${o?.name ?? 'Its owner'} unravels the link with ${itemLabel(ctx, m)}.`);
  return null;
}

/** Sam's call: a mage linked to a wand restores a charge with a point of the day's Effort. */
export function recharge(ctx: WastesContext, w: WastesWorld, uid: string): string | null {
  const m = held(w, uid);
  const item = m && itemOf(ctx, m.item);
  if (!m || item?.kind !== 'wand') return 'no such wand';
  const o = m.linked ? member(w, m.linked) : undefined;
  if (!o || !isMage(o)) return 'only a mage linked to it can recharge it';
  if ((m.charges ?? 0) >= item.charges) return 'it’s fully charged';
  const left = effortLeft(ctx, w, o);
  if (left < 1) return `${o.name} has no Effort left today`;
  w.effort = { ...w.effort, [o.id]: left - 1 };
  change(pack(w), m, { charges: (m.charges ?? 0) + 1 });
  addLog(w, `${o.name} pours Effort into ${item.name}.`);
  return null;
}

/** An elixir, drunk between fights: hit points back, System Strain eased; then it's gone. */
export function drink(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  uid: string,
  who: string,
): string | null {
  const m = held(w, uid);
  const item = m && itemOf(ctx, m.item);
  const o = member(w, who);
  if (!m || item?.kind !== 'elixir') return 'no such elixir';
  if (!o) return elsewhere(w, who) ?? 'no such operator';
  if (w.encounter) return 'not now';
  const healed = item.heal ? Math.max(0, roll(rng, item.heal).total) : 0;
  replaceOperator(w, who, (x) => ({ ...x, hp: Math.min(x.maxHp, x.hp + healed) }));
  const eased = Math.min(item.strain, w.strain[who] ?? 0);
  if (eased > 0) {
    const rest = (w.strain[who] as number) - eased;
    w.strain = Object.fromEntries(
      Object.entries({ ...w.strain, [who]: rest }).filter(([, s]) => s > 0),
    );
  }
  const goods = pack(w);
  goods.magic = goods.magic.filter((x) => x !== m);
  // Any elixir burns out a zombie infection (Sam's call, 8f2).
  cureInfection(w, who, itemLabel(ctx, m));
  addLog(
    w,
    `${o.name} drinks ${itemLabel(ctx, m)}${healed ? `, healing ${healed}` : ''}${eased ? `, easing ${eased} Strain` : ''}.`,
  );
  return null;
}

/** Sam's call: a shift of study on a grimoire; enough shifts teach the mage its spell. */
export function study(ctx: WastesContext, w: WastesWorld, who: string, uid: string): string | null {
  const o = member(w, who);
  const goods = pack(w);
  const g = goods.grimoires.find((x) => x.uid === uid);
  if (!o || !g) return 'no such grimoire';
  if (!isMage(o)) return `${o.name} isn't a Spellcaster`;
  if (o.spells.includes(g.spell)) return `${o.name} already knows it`;
  const t = ctx.rules.magic.treasure.grimoire;
  const why = timeProblem(ctx, w, t.stepsPerShift);
  if (why) return why;
  passSteps(ctx, w, t.stepsPerShift);
  if (turnedBefore(w, o, 'the shift’s study was done')) return null;
  const done = (g.studied[who] ?? 0) + 1;
  const name = ctx.data.spells.find((s) => s.id === g.spell)?.name ?? g.spell;
  if (done < t.shifts) {
    goods.grimoires = goods.grimoires.map((x) =>
      x.uid === uid ? { ...x, studied: { ...x.studied, [who]: done } } : x,
    );
    addLog(w, `${o.name} studies the grimoire of ${name} (${done} of ${t.shifts}).`);
    return null;
  }
  goods.grimoires = goods.grimoires.map((x) =>
    x.uid === uid ? { ...x, studied: without(x.studied, who) } : x,
  );
  replaceOperator(w, who, (x) => ({ ...x, spells: [...x.spells, g.spell] }));
  addLog(w, `${o.name} learns ${name} from the grimoire.`);
  return null;
}
