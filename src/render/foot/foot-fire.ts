// Pinning a foe and covering fire as orders in a Chrome fight on foot (docs/rules-adaptation.md,
// Chrome Wastes: Pin and Covering fire): who would be caught, and the chances. Pure.
import { pinChance } from '../../game/cwn/combat/fire-actions.ts';
import { rakeOdds, type RakeOdds } from '../../game/cwn/combat/rake.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { BANDS, BURST_ROUNDS, type Band } from '../../rules/cwn/bands.ts';
import { PIN_HIT, SUPPRESS_ROUNDS } from '../../rules/cwn/fire.ts';
import { diceText } from '../bestiary-view.ts';
import { nameParts } from '../chip-name.ts';
import { FOOT_KEYS, rowOf, type OrderRow } from './foot-orders.ts';
import { listed, percent, span, type OddsText } from './odds-text.ts';

/** Pinning a foe with the gun in hand, among the team moves, as it is for the rest to use. */
export function pinRow(b: Battle, c: Combatant, t: Combatant, hand: number): OrderRow {
  const chance = `${percent(pinChance(t))}%`;
  return {
    ...rowOf(b, {
      ...{ id: 'pin', key: FOOT_KEYS.pin, name: 'Pin', uses: 'Main', team: true },
      detail: `${BURST_ROUNDS} rounds, no damage; ${chance} it can’t move and has ${PIN_HIT} to shoot next turn`,
      long: true,
      action: { kind: 'pin', actor: c.id, weapon: hand, target: t.id },
    }),
    chance,
  };
}

/** Numbers in a row, three or more of them, as "1 to 4". */
function runs(nos: readonly string[]): string[] {
  const all: string[][] = [];
  for (const no of nos) {
    const last = all.at(-1);
    if (last && Number(no) === Number(last.at(-1)) + 1) last.push(no);
    else all.push([no]);
  }
  return all.flatMap((r) => (r.length > 2 ? [`${r[0]} to ${r.at(-1)}`] : r));
}

/** Names with their numbers together: "Gang Member 1 to 4 and 7". */
function together(names: readonly string[]): string {
  const by = new Map<string, string[]>();
  for (const n of names) {
    const { owner, stem, no } = nameParts(n);
    by.set(owner + stem, [...(by.get(owner + stem) ?? []), no]);
  }
  return listed([...by].map(([stem, nos]) => `${stem} ${listed(runs(nos))}`.trimEnd()));
}

/** Those caught, the likeliest to be hit first, a chance to each group: "60% Mara and Ives". */
function chances(caught: RakeOdds['caught']): string {
  const by = new Map<number, string[]>();
  for (const { name, chance } of [...caught].sort((x, y) => y.chance - x.chance))
    by.set(percent(chance), [...(by.get(percent(chance)) ?? []), name]);
  return [...by].map(([chance, names]) => `${chance}% ${together(names)}`).join(', ');
}

function rakeText({ caught, safe, dice }: RakeOdds): OddsText | null {
  if (caught.length === 0) return null;
  const hits = caught.map((x) => percent(x.chance));
  return {
    hit: `${span(Math.min(...hits), Math.max(...hits))}%`,
    dice: `½ ${diceText(dice)}`,
    range: span(Math.min(...caught.map((x) => x.min)), Math.max(...caught.map((x) => x.max))),
    notes: [
      `catches ${caught.length}: ${chances(caught)}`,
      ...(safe.length > 0 ? [`safe in heavy cover: ${together(safe)}`] : []),
    ],
  };
}

/** Covering fire over a band with the gun in hand, if it is one for it. */
export function rakeRows(b: Battle, c: Combatant, band: Band, hand: number): OrderRow[] {
  const w = c.weapons[hand];
  if (!b.ground || !w?.suppress) return [];
  const odds = rakeOdds(b, c, w, band);
  const row = rowOf(b, {
    ...{ id: `rake:${band}`, key: FOOT_KEYS.rake, name: 'Covering fire', uses: 'Main' },
    detail: `${band}, ${SUPPRESS_ROUNDS} rounds`,
    action: { kind: 'suppress', actor: c.id, weapon: hand, band },
  });
  return [{ ...row, odds: rakeText(odds) }];
}

/** Covering fire over each band there is, for the More window. */
export const allRakes = (b: Battle, c: Combatant, hand: number): OrderRow[] =>
  BANDS.flatMap((band) => rakeRows(b, c, band, hand)).filter((r) => r.why === null);
