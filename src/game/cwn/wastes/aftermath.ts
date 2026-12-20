// After a fight or a parting volley in the Chrome Wastes: the dying get one last try at
// stabilizing (vendor/cwn-srd/ 2.5.1), the crew's hurts, drones, guns, and the rig go back to the
// world.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { cwnStabilizeDifficulty } from '../../../rules/cwn/injury.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { Battle, Combatant } from '../combat/types.ts';
import { RIG } from './party-side.ts';
import { disable, fleetId } from './fleet.ts';
import { artCheck } from '../combat/arts.ts';
import { modsAfterFight } from './mod-charges.ts';
import { magicAfterFight } from './magic.ts';
import { wandsAfterFight } from './magic-gear.ts';
import { spiritsAfterFight } from './spirits.ts';
import { ammo } from './party.ts';
import { addLog } from './world.ts';
import { catchInfections } from './infection.ts';
import { afterLoss, loseOperator } from './losses.ts';

const emptied = (c: Combatant) =>
  c.weapons.reduce((t, wp) => t + ((wp.magazine ?? 0) - (wp.loaded ?? 0)), 0);

/** 2.5.1: the crew's best medic left standing stabilizes each of the dying, or they die. */
export function tendDying(w: WastesWorld, b: Battle, fallen: readonly Combatant[], rng: Rng): void {
  const medic = b.combatants
    .filter((c) => c.kind === 'operator' && c.status === 'up' && c.skills.heal !== undefined)
    .sort((a, z) => (z.skills.heal as number) - (a.skills.heal as number))[0];
  for (const c of fallen.filter((x) => x.status === 'mortal')) {
    const saved =
      medic !== undefined &&
      cwnSkillCheck(
        rng,
        medic.skills.heal as number,
        medic.intDexModifier + artCheck(medic, 'heal'),
        cwnStabilizeDifficulty(c.mortalRounds, medic.hasMedkit),
      ).success;
    c.status = saved ? 'stable' : 'dead';
    addLog(w, saved ? `${medic.name} stabilizes ${c.name}.` : `${c.name} dies of their wounds.`);
  }
}

/**
 * The dying are stabilized by the best medic or die; the stabilized and the knocked out come to
 * on 1 HP, the stabilized Frail (2.5.1). Guns, the vehicles' mounts too, are topped up from the
 * bullets left. The rig and kept vehicles keep their damage; the dead leave the crew.
 */
export function bringBackCrew(w: WastesWorld, b: Battle, rng: Rng): void {
  const ops = b.combatants.filter((c) => c.kind === 'operator');
  tendDying(w, b, ops, rng);
  const rig = b.combatants.find((c) => c.id === RIG);
  const cars = w.fleet.flatMap((v) => {
    const c = b.combatants.find((x) => x.id === fleetId(v));
    return c ? [{ v, c }] : [];
  });
  // Operators always carry a count of spare rounds; only foes have none.
  const spare = ops.reduce((s, c) => s + (c.spareRounds as number), 0);
  const mounts = [...(rig ? [rig] : []), ...cars.map((x) => x.c)];
  const used = [...ops, ...mounts].reduce((s, c) => s + emptied(c), 0);
  // With no operator in it, the fight never drew on the bullets, so there's no count to bring back.
  if (ops.length > 0) ammo(w).bullets = Math.max(0, spare - used);
  if (rig) w.rig.hp = Math.max(0, rig.hp);
  // A kept vehicle at 0 HP is disabled like the rig, and towed until a garage repairs it.
  for (const { v, c } of cars) {
    if (c.hp > 0) v.hp = c.hp;
    else {
      disable(w, v.uid);
      addLog(w, `The ${c.name.toLowerCase()} is disabled: it needs a tow and a garage.`);
    }
  }
  // Access spent hacking in the fight is gone for the day (4.1.3).
  w.access = { ...w.access, ...b.access };
  // The bitten save or are Infected (Sam's call, 8f2).
  catchInfections(w, b, rng);
  magicAfterFight(w, ops);
  wandsAfterFight(w, ops);
  const dead = ops.filter((c) => c.status === 'dead').map((c) => c.id);
  w.crew = w.crew.flatMap((o) => {
    const c = ops.find((x) => x.id === o.id);
    // An operator left out of the fight (a hacker jacked in elsewhere) comes back as they were.
    if (!c) return [o];
    if (c.status === 'dead') {
      addLog(w, `${o.name} is dead.`);
      return [];
    }
    const drones = o.drones.map((d, j) => {
      const dc = b.combatants.find((x) => x.id === `${o.id}-drone-${j}`);
      return dc ? { ...d, hp: Math.max(0, dc.hp) } : d;
    });
    // Knocked out by overcasting, they keep their hit points (6.1.3.3).
    const out = c.status === 'down' && c.spell.outUntil !== null;
    const hp = c.status === 'up' || c.status === 'fled' || out ? c.hp : 1;
    return [{ ...modsAfterFight(o, c), hp, drones }];
  });
  spiritsAfterFight(w, b);
  for (const id of dead) loseOperator(w, id);
  if (dead.length > 0 && afterLoss(w)) return;
  // Heal Injury lifts Frailty (6.1.3.5).
  const cured = (id: string) => ops.find((c) => c.id === id)?.frail === false;
  const kept = w.frail.filter((f) => w.crew.some((o) => o.id === f.id) && !cured(f.id));
  // 2.5.1: those brought back from Mortal Injury are Frail.
  const frail = ops.filter((c) => c.status === 'stable' && !kept.some((f) => f.id === c.id));
  w.frail = [...kept, ...frail.map((c) => ({ id: c.id, tried: false }))];
  for (const c of frail) addLog(w, `${c.name} is Frail.`);
}
