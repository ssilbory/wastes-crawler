// The crew's gear that takes mods (docs/rules-adaptation.md, Chrome Wastes: Gear mods): carried
// weapons and suits, drones, and implants, where each is, and changing what's fitted to it.
import type { FittedMod, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { usable } from '../combat/weapon-lines.ts';
import type { GearKind, ModTarget } from '../gear-mods.ts';
import { wearing } from './inventory.ts';
import { replaceOperator, type WastesContext } from './world.ts';

/** Where a piece of gear is: its owner, and its place in their inventory, drones, or cyber. */
export interface GearPlace {
  kind: GearKind;
  owner: string;
  at: number;
}

export interface GearLine {
  place: GearPlace;
  owner: string;
  target: ModTarget;
  /** A weapon or suit split off its stack for mods. */
  serial: string | null;
  /** A drone at 0 HP: no one builds on it or keeps it up. */
  wrecked: boolean;
}

/** Everything the crew has that could take mods, modded or not. */
export function crewGear(ctx: WastesContext, w: WastesWorld): GearLine[] {
  return w.crew.flatMap((o) => {
    const line = (target: ModTarget, at: number, serial?: string, wrecked = false): GearLine => ({
      place: { kind: target.kind, owner: o.id, at },
      owner: o.name,
      target,
      serial: serial ?? null,
      wrecked,
    });
    const carried = o.inventory.flatMap(({ kind, id, serial, mods = [] }, at) => {
      if (kind === 'weapon') {
        const item = ctx.data.weapons.find((x) => x.id === id);
        return item && usable(item) ? [line({ kind, item, mods }, at, serial)] : [];
      }
      if (kind !== 'armor') return [];
      const item = ctx.data.armor.find((x) => x.id === id);
      return item && item.kind !== 'accessory' ? [line({ kind, item, mods }, at, serial)] : [];
    });
    const drones = o.drones.flatMap(({ model, hp, mods = [] }, at) => {
      const item = ctx.data.drones.find((x) => x.id === model);
      return item ? [line({ kind: 'drone', item, mods }, at, undefined, hp === 0)] : [];
    });
    const cyber = o.cyber.flatMap(({ id, mods = [] }, at) => {
      const item = ctx.data.cyberware.find((x) => x.id === id);
      return item ? [line({ kind: 'cyber', item, mods }, at)] : [];
    });
    return [...carried, ...drones, ...cyber];
  });
}

export const gearAt = (ctx: WastesContext, w: WastesWorld, p: GearPlace): GearLine | null =>
  crewGear(ctx, w).find(
    ({ place }) => place.kind === p.kind && place.owner === p.owner && place.at === p.at,
  ) ?? null;

/** What's fitted to a piece of gear, changed in place. */
export function setMods(w: WastesWorld, place: GearPlace, mods: readonly FittedMod[]): void {
  const change = <T extends { mods?: FittedMod[] | undefined }>(xs: readonly T[]): T[] =>
    xs.map((x, i) => {
      if (i !== place.at) return x;
      const out = { ...x };
      delete out.mods;
      if (mods.length > 0) out.mods = [...mods];
      return out;
    });
  replaceOperator(w, place.owner, (o) => {
    if (place.kind === 'drone') return { ...o, drones: change(o.drones) };
    if (place.kind === 'cyber') return { ...o, cyber: change(o.cyber) };
    return { ...o, inventory: change(o.inventory) };
  });
}

/** The next place in the order mods went on: past every mod the crew and its vehicles have now. */
export function nextSeq(w: WastesWorld): number {
  const gear = w.crew.flatMap((o) => [...o.inventory, ...o.drones, ...o.cyber]);
  const seqs = gear.flatMap((g) => (g.mods ?? []).map((m) => m.seq ?? 0));
  const vehicles = [w.rig, ...w.fleet].flatMap((v) => v.seq ?? []);
  return 1 + Math.max(0, ...seqs, ...vehicles);
}

/** Splits one unit off its stack, the one worn if any is, with a serial of its own; its serial. */
export function splitUnit(w: WastesWorld, place: GearPlace): string {
  const o = w.crew.find((x) => x.id === place.owner) as Operator;
  const item = o.inventory[place.at] as Operator['inventory'][number];
  if (item.serial !== undefined) return item.serial;
  const taken = new Set(w.crew.flatMap((x) => x.inventory.map((i) => i.serial)));
  let n = 1;
  while (taken.has(`${item.id}-${n}`)) n += 1;
  const serial = `${item.id}-${n}`;
  const rest = item.quantity > 1 ? [{ ...item, quantity: item.quantity - 1 }] : [];
  const inventory = o.inventory.flatMap((i) =>
    i === item ? [...rest, { ...item, quantity: 1, serial }] : [i],
  );
  const worn = item.kind === 'armor' && o.worn === item.id && o.wornSerial === undefined;
  const out = { ...o, inventory };
  replaceOperator(w, o.id, worn ? wearing(out, item.id, serial) : out);
  return serial;
}

/** Puts a unit with no mods left back with the plain ones of its kind. */
export function rejoinStack(w: WastesWorld, serial: string): void {
  for (const o of w.crew) {
    const item = o.inventory.find((i) => i.serial === serial);
    if (!item || (item.mods ?? []).length > 0) continue;
    const { kind, id } = item;
    const others = o.inventory.filter((i) => i !== item);
    const stack = others.find((i) => i.kind === kind && i.id === id && i.serial === undefined);
    const inventory = stack
      ? others.map((i) => (i === stack ? { ...i, quantity: i.quantity + 1 } : i))
      : o.inventory.map((i) => (i === item ? { kind, id, quantity: 1 } : i));
    const out = { ...o, inventory };
    replaceOperator(w, o.id, o.wornSerial === serial ? wearing(out, id) : out);
  }
}
