// A fight at a parked rig held by guards alone (Sam's call, docs/rules-adaptation.md, Chrome Wastes:
// Hired guards): the player has no one there to order, so the game plays it at once and reports it.
import type {
  Away,
  Encounter,
  RigNight,
  WastesEncounter,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { autoResolve } from '../combat/ai.ts';
import type { Status } from '../combat/types.ts';
import { bringBackCrew } from './aftermath.ts';
import { beginFight } from './begin-fight.ts';
import { encounterKey, noteBeaten } from './known-foes.ts';
import { foeName, tableOf } from './meetings.ts';
import { bringBackPassengers } from './parting.ts';
import { rigGuards } from './party.ts';
import { quiet, rob } from './rig-night.ts';
import { fallenFoes, haul, lootShares } from './spoils.ts';
import { addLog, type WastesContext } from './world.ts';

/**
 * The guards fight the foes waiting at the rig. A win leaves bullets and scrap in it, a loss leaves
 * it to thieves, and foes who can't finish it give up and go.
 */
export function guardsFight(ctx: WastesContext, w: WastesWorld, away: Away, rng: Rng): void {
  const enc = away.rigEncounter as Encounter;
  const e = tableOf(ctx, w)[enc.entry] as WastesEncounter;
  const guards = rigGuards(w);
  away.rigEncounter = null;
  w.encounter = enc;
  const b = beginFight(ctx, w, rng);
  autoResolve(b, rng);
  bringBackCrew(w, b, rng);
  bringBackPassengers(ctx, w, b, rng);
  const ended = (status: Status) =>
    guards
      .filter((g) => b.combatants.some((c) => c.id === g.id && c.status === status))
      .map((g) => g.name);
  const fell = ended('dead');
  const ran = ended('fled');
  const report = (result: NonNullable<RigNight['guards']>['result']) => ({ result, fell, ran });
  const who = guards.map((g) => g.name).join(', ');
  const foes = foeName(ctx, e);
  const losses = Object.entries({ Dead: fell, Ran: ran })
    .filter(([, names]) => names.length > 0)
    .map(([how, names]) => ` ${how}: ${names.join(', ')}.`)
    .join('');
  if (b.winner === 'enemy') {
    addLog(w, `${who} lost the rig to ${foes}.${losses}`);
    rob(ctx, w, away, true);
    away.lastNight = {
      ...(away.lastNight as RigNight),
      entry: enc.entry,
      guards: report('lost'),
    };
  } else {
    const won = b.winner === 'party';
    const { bullets, scrap } = won
      ? haul(ctx, w, { ...e, fuel: null }, lootShares(e, fallenFoes(b).length), rng)
      : { bullets: 0, scrap: 0 };
    if (won) noteBeaten(w, [encounterKey(e)]);
    addLog(
      w,
      (won
        ? `${who} beat ${foes} at the rig, and put by ${bullets} bullets and ${scrap} scrap.`
        : `${who} held the rig until ${foes} gave up.`) + losses,
    );
    away.lastNight = {
      ...quiet,
      event: 'attacked',
      entry: enc.entry,
      guards: report(won ? 'won' : 'stalled'),
    };
  }
  w.encounter = null;
}
