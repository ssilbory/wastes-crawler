// The fittings and guns a garage can take off, fit, mount, or buy for a vehicle, a row each, with
// what each change does to it and what it costs the crew
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.2.1, 3.9.2, 3.9.3). Pure.
import type { Operator, Part, WastesWorld } from '../data/schemas/cwn/index.ts';
import { fittingsOf, roomOf, vehicleStats } from '../game/cwn/vehicles.ts';
import { givesQuarters, hasQuarters } from '../game/cwn/wastes/care.ts';
import {
  fitOf,
  fitStats,
  hasVehicle,
  hostName,
  hostOf,
  loadoutOf,
  workingOf,
  type Loadout,
  type VehicleRef,
} from '../game/cwn/wastes/chassis.ts';
import { garageHere } from '../game/cwn/wastes/garage.ts';
import { givesOffroad } from '../game/cwn/wastes/pace.ts';
import { pack } from '../game/cwn/wastes/party.ts';
import {
  partName,
  partPrice,
  partSaleProblem,
  partsOn,
  samePart,
  withoutPart,
  withPart,
} from '../game/cwn/wastes/parts.ts';
import {
  lastGun,
  losesQuarters,
  refitOffers,
  refitProblem,
  takeOffProblem,
  type PartSource,
} from '../game/cwn/wastes/refit.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { goodsText } from './goods-view.ts';
import { dollars } from './money-text.ts';
import { noOffroadText, offroadNote } from './pace-view.ts';
import { noQuartersText } from './quarters-view.ts';
import type { Row } from './service-rows.ts';

/** One of a vehicle's numbers before a change and after it, as words. */
export interface Change {
  name: string;
  before: string;
  after: string;
  /** Whether the vehicle doesn't have room for it. */
  over: boolean;
}

/** What picking a row does: a part comes off, or goes on from the shelf, the parts, or a person. */
export type RefitDoes = { part: Part; problem: string | null } & (
  | { kind: 'off' }
  | { kind: 'fit'; from: PartSource; sale: { price: number; problem: string | null } | null }
);

export interface RefitRow extends Row<RefitDoes> {
  changes: Change[];
  /** What the crew stands to lose by it, to say before it's done, or null. */
  warning: string | null;
}

/** A row's own reason, with what's said over the whole list left out. */
const inWords = (problem: string | null, shared: string | null) =>
  problem && problem !== shared ? ` · ${problem}` : '';

/** The numbers a change of parts moves, its Power, Mass, and hardpoints with every mod's counted. */
function changes(ctx: WastesContext, w: WastesWorld, ref: VehicleRef, to: Loadout): Change[] {
  const fit = fitOf(ctx, w, ref);
  const mods = workingOf(w, ref);
  const numbers = (l: Loadout) => {
    const { power, mass, guns } = roomOf(fitStats(ctx, { ...fit, ...l }));
    const { crew, armor, hp } = vehicleStats(ctx.data, ctx.rules.vehicles, { ...l, mods });
    const room = [
      { name: 'Power', ...power },
      { name: 'Mass', ...mass },
      { name: 'Hardpoints', ...guns },
    ].map((r) => ({ name: r.name, text: `${r.used}/${r.has}`, over: r.used > r.has }));
    const plain = Object.entries({ Seats: crew, Armor: armor, HP: hp }).map(([name, n]) => ({
      name,
      text: `${n}`,
      over: false,
    }));
    return [...room, ...plain];
  };
  const after = numbers(to);
  return numbers(loadoutOf(ctx, w, ref)).map(({ name, text }, i) => {
    const next = after[i] as (typeof after)[number];
    return { name, before: text, after: next.text, over: next.over };
  });
}

const service = (ctx: WastesContext, id: string) =>
  ctx.rules.vehicles.fittings.find((f) => f.id === id)?.service;

/** What a fitting or a gun is, in the SRD's words and numbers. */
function partText(ctx: WastesContext, { kind, id }: Part, ref: VehicleRef): string[] {
  if (kind === 'weapon') return goodsText(ctx, 'weapon', id);
  return fittingsOf(ctx.data, ctx.rules.vehicles)
    .filter((f) => f.id === id)
    .flatMap((f) => [f.text, ...(givesOffroad(ctx, [id]) ? [offroadNote(ctx, ref)] : [])]);
}

/** What a rig without a Tool Rack can't do (3.9.2; Field fix, Gear mods). */
export const NO_RACK =
  'Without a Tool Rack on the rig, the crew can’t mod weapons or armor at camp, strip vehicle mods away from a garage, or get a disabled rig running in the wild.';

/** What to say before a part comes off, or null when there's nothing to lose. */
function offWarning(ctx: WastesContext, w: WastesWorld, part: Part, ref: VehicleRef) {
  if (losesQuarters(ctx, w, part, ref)) return noQuartersText(ctx);
  if (ref !== 'rig' || part.kind !== 'fitting') return null;
  if (givesOffroad(ctx, [part.id])) return noOffroadText(ctx);
  return service(ctx, part.id) === 'tool-rack' ? NO_RACK : null;
}

/** What to know about a part that isn't in its own description or numbers. */
function fitNotes(ctx: WastesContext, w: WastesWorld, part: Part, ref: VehicleRef): string[] {
  if (part.kind !== 'fitting' || !givesQuarters(ctx, [part.id])) return [];
  if (ref !== 'rig') return ['The crew lives in the rig: quarters in another vehicle do nothing.'];
  const { price, monthDays } = ctx.content.living;
  return hasQuarters(ctx, w)
    ? []
    : [
        `The crew stops living as squatters, and pays ${dollars(price)} each for every ${monthDays} days again.`,
      ];
}

/** The parts on a vehicle, one row for those alike, to take off one at a time. */
function onRows(ctx: WastesContext, w: WastesWorld, ref: VehicleRef, shared: string | null) {
  const now = loadoutOf(ctx, w, ref);
  const on = partsOn(now);
  return on
    .filter((p, i) => on.findIndex((q) => samePart(p, q)) === i)
    .map((part): RefitRow => {
      const n = on.filter((q) => samePart(part, q)).length;
      const name = partName(ctx, part);
      const problem = takeOffProblem(ctx, w, part, ref);
      const to = changes(ctx, w, ref, withoutPart(now, part));
      // The hit points kept are those of every mod fitted, though one out of upkeep gives none.
      const most = fitStats(ctx, { ...fitOf(ctx, w, ref), ...withoutPart(now, part) }).hp;
      return {
        key: `on-${part.kind}-${part.id}`,
        name,
        line: `On ${hostName(ctx, w, ref)}: ${name}${n > 1 ? ` ×${n}` : ''}${inWords(problem, shared)}`,
        text: [
          ...partText(ctx, part, ref),
          ...(most < hostOf(w, ref).hp ? [`Its hit points drop to ${most}.`] : []),
        ],
        does: { kind: 'off', part, problem },
        changes: to,
        warning: offWarning(ctx, w, part, ref),
      };
    });
}

/** Everything the garage can do to a vehicle's fittings and guns; with none here, what it has. */
export function refitRows(ctx: WastesContext, w: WastesWorld, picked: VehicleRef): RefitRow[] {
  const ref = hasVehicle(w, picked) ? picked : 'rig';
  // Said once over the list, not on every row.
  const shared = refitProblem(ctx, w, ref);
  const now = loadoutOf(ctx, w, ref);
  const { parts } = pack(w);
  const offers = refitOffers(ctx, w, ref).filter((o) => o.from !== 'shelf' || garageHere(ctx, w));
  const fits = offers.map(({ part, from, dollars: price, problem }): RefitRow => {
    const name = partName(ctx, part);
    const owner =
      typeof from === 'string' ? null : (w.crew.find((o) => o.id === from.operator) as Operator);
    const n = parts.filter((p) => samePart(p, part)).length;
    const what = owner
      ? { key: `gun-${owner.id}`, line: `Mount ${owner.name}’s ${name}` }
      : from === 'shelf'
        ? { key: 'buy', line: `Buy: ${name} · ${dollars(price)}` }
        : { key: 'part', line: `In parts: ${name}${n > 1 ? ` ×${n}` : ''}` };
    const to = changes(ctx, w, ref, withPart(now, part));
    const hp = to.find((c) => c.name === 'HP') as Change;
    const sale =
      from === 'parts'
        ? { price: partPrice(ctx, part), problem: partSaleProblem(ctx, w, part) }
        : null;
    return {
      key: `${what.key}-${part.kind}-${part.id}`,
      name: owner ? `${owner.name}’s ${name}` : name,
      line: `${what.line}${inWords(problem, shared)}`,
      text: [
        ...partText(ctx, part, ref),
        ...fitNotes(ctx, w, part, ref),
        ...(hp.after === hp.before
          ? []
          : ['Its new hit points have to be repaired like lost ones.']),
      ],
      does: { kind: 'fit', part, from, problem, sale },
      changes: to,
      warning:
        owner && lastGun(ctx, owner, part.id)
          ? `It’s ${owner.name}’s only gun. If it comes off again it goes to the crew’s parts, not back to ${owner.name}.`
          : null,
    };
  });
  return [...onRows(ctx, w, ref, shared), ...fits];
}

/** The fittings and guns that go with a vehicle when it's sold or left, as a warning, or null. */
export function goesWith(ctx: WastesContext, w: WastesWorld, ref: VehicleRef): string | null {
  const names = partsOn(loadoutOf(ctx, w, ref)).map((p) => partName(ctx, p));
  if (names.length === 0) return null;
  return `What’s fitted goes with it for no extra money: ${names.join(', ')}. Take its parts off at a garage first to keep or sell them.`;
}
