import { describe, expect, it } from 'vitest';
import type {
  CwnWeapon,
  Hideout,
  Npc,
  WastesWorld,
} from '../../../../src/data/schemas/cwn/index.ts';
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import { npcCombatant, withHeavyWeapon } from '../../../../src/game/cwn/combat/foes.ts';
import { vehicleCombatant } from '../../../../src/game/cwn/combat/vehicles.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { vehicleStats } from '../../../../src/game/cwn/vehicles.ts';
import { alarmPlan } from '../../../../src/game/cwn/crawl/raid-fight.ts';
import { raiseAlert } from '../../../../src/game/cwn/crawl/raid.ts';
import { beginFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { footFoes } from '../../../../src/game/cwn/wastes/road-fight.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { drivePlan } from '../../../../src/game/cwn/wastes/vehicle-raid.ts';
import { targetLabel } from '../../../../src/render/cwn-commands.ts';
import { detailOf } from '../../../../src/render/cwn-field.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle, foe, nth } from '../combat/helpers.ts';
import { campOf, JACKALS, raidOf, raiding } from '../crawl/raid-helpers.ts';
import { beside, fight, limited } from './drive-in-helpers.ts';
import { ctx } from './helpers.ts';

const RIFLE = 'anti-materiel-rifle';
const SAINTS = 'rust-saints-yard';
const heavy = { weapon: RIFLE, count: 2 };
const rifle = ctx.data.weapons.find((w) => w.id === RIFLE) as CwnWeapon;
const armed = (c: Combatant) => c.weapons.some((w) => w.id === RIFLE);
const everyCamp = ctx.content.maps.flatMap((m) => m.hideouts);

/** The Rust Saints with a car: one aboard, then waves of two, the first two on foot armed. */
const camp = (patch: Partial<Hideout> = {}): Hideout => ({
  ...campOf(SAINTS).hideout,
  drive: { aboard: 1, waveSize: 2, waveEvery: 2, heavy },
  ...patch,
});
/** Who comes in each wave, each with whether they carry a rifle. */
const wavesOf = (h: Hideout, pool: number, parked = true) =>
  drivePlan(ctx, h, pool, 'close', parked).waves.map((w) => [
    w.round,
    w.combatants.filter((c) => c.kind === 'npc').map((c) => [c.aboard !== null, armed(c)]),
  ]);

describe('the rifles at a camp driven into', () => {
  it('go to the first two on foot, in the order they come, and to no one aboard', () => {
    const [aboard, gunner, plain] = [
      [true, false],
      [false, true],
      [false, false],
    ];
    expect(wavesOf(camp(), 6)).toEqual([
      [1, [aboard, gunner]],
      [3, [gunner, plain]],
      [5, [plain, plain]],
    ]);
  });

  it('go to as many as there are, and to the first two of all with the vehicle gone', () => {
    expect(wavesOf(camp(), 1)).toEqual([[1, [[true, false]]]]);
    expect(wavesOf(camp(), 2)).toEqual([
      [
        1,
        [
          [true, false],
          [false, true],
        ],
      ],
    ]);
    expect(wavesOf(camp(), 3, false)).toEqual([
      [
        1,
        [
          [false, true],
          [false, true],
        ],
      ],
      [3, [[false, false]]],
    ]);
    expect(wavesOf(camp(), 0)).toEqual([]);
  });

  it('are fired with a full magazine at the gunner’s own bonus, beside their own weapons', () => {
    const [, gunner] = drivePlan(ctx, camp(), 2).waves[0]?.combatants.slice(1) ?? [];
    expect(gunner?.weapons.map((w) => [w.name, w.hit, w.loaded])).toEqual([
      ['Anti-Materiel Rifle', 4, 5],
      ['Heavy Pistol', 4, 8],
    ]);
    expect(gunner?.weapons[0]).toMatchObject({
      damage: { count: 3, sides: 8, modifier: 0 },
      heavy: true,
      vsMachines: true,
      twoHanded: true,
    });
    // The fight's strip tells each foe's guns, and its target list the heavy ones.
    expect(targetLabel(gunner as Combatant)).toBe(
      'Veteran Gang Bruiser 2 (close, anti-materiel rifle)',
    );
    expect(detailOf(battle([gunner as Combatant]), gunner as Combatant)).toContain(
      'Anti-Materiel Rifle 5/5 · Heavy Pistol 8/8',
    );
    expect(targetLabel(foe('p'))).toBe('p (close)');
    const [car] = drivePlan(ctx, camp(), 2).waves[0]?.combatants ?? [];
    expect(targetLabel(car as Combatant)).toBe('Car (close)');
    const orcs = drivePlan(ctx, camp({ foes: campOf('rotfang-camp').hideout.foes }), 2);
    expect(orcs.waves[0]?.combatants[2]?.weapons[0]).toMatchObject({ id: RIFLE, hit: 3 });
    const dog = ctx.data.npcs.find((n) => n.rangedAttack === null) as Npc;
    const biter = npcCombatant(ctx.data, dog, 0, 'close');
    expect(withHeavyWeapon(biter, rifle).weapons[0]?.hit).toBe(dog.meleeAttack);
    expect(armed(biter)).toBe(false);
  });

  it('go to a summoner, not the spirits beside them', () => {
    const foes = { ...camp().foes, kind: 'creature' as const, id: 'street-summoner' };
    const all = drivePlan(ctx, camp({ foes }), 4).waves.flatMap((w) => w.combatants);
    expect(all.some((c) => c.spirit)).toBe(true);
    expect(all.filter((c) => armed(c)).map((c) => c.id)).toEqual([
      'street-summoner-1',
      'street-summoner-2',
    ]);
  });

  it('are at every shipped camp but the Jackals’', () => {
    for (const h of everyCamp) {
      const out = drivePlan(ctx, h, h.drive?.out ?? h.defenders).waves.flatMap((w) => w.combatants);
      expect(out.filter(armed), h.id).toHaveLength(h.id === JACKALS ? 0 : 2);
      expect(out.filter((c) => c.kind === 'npc').length, h.id).toBeGreaterThanOrEqual(4);
    }
  });

  it('stay out of raids on foot and fights away from the camp', () => {
    const w = raiding({ id: SAINTS });
    raidOf(w).alert = 2;
    raiseAlert(ctx, w, 'A shot.');
    const foes = alarmPlan(ctx, w).waves?.flatMap((x) => x.combatants) ?? [];
    expect(foes).toHaveLength(6);
    expect(foes.some(armed)).toBe(false);
    expect(footFoes(ctx, camp().foes, 3, 'close').some(armed)).toBe(false);
  });
});

describe('an anti-materiel rifle in a foe’s hands (3.4.4)', () => {
  const vehicle = (model: string) => {
    const stats = vehicleStats(ctx.data, ctx.rules.vehicles, { model, fittings: [], weapons: [] });
    return vehicleCombatant(ctx.data, stats, [], stats.hp, 'v', stats.name, 'party');
  };
  const shoot = (model: string, faces: number[], gunner = withHeavyWeapon(foe('g'), rifle)) => {
    const target = vehicle(model);
    const b = battle([gunner, target]);
    attack(b, scriptedRng(faces), gunner, nth(gunner.weapons, 0), target);
    return { log: b.log.at(-1), lost: target.maxHp - target.hp, armor: target.armor };
  };

  it('hurts an APC, which small arms can’t', () => {
    expect(shoot('apc', [20, 8, 8, 8, 1])).toMatchObject({
      lost: 24,
      log: 'g hits APC with Anti-Materiel Rifle for 24.',
    });
    expect(shoot('apc', [], foe('p')).lost).toBe(0);
  });

  it('makes a Traumatic Hit on a vehicle: three times the damage, less its Armor', () => {
    const { log, lost, armor } = shoot('truck', [20, 4, 4, 2, 12]);
    expect(armor).toBeGreaterThan(0);
    expect(lost).toBe(3 * 10 - armor);
    expect(log).toContain('with Anti-Materiel Rifle, a Traumatic Hit, for');
  });
});

/** The content with the Jackals given rifles, for the helpers that fight at their camp. */
const withRifles = () => {
  const by = limited(6);
  const maps = by.content.maps.map((m) => ({
    ...m,
    hideouts: m.hideouts.map((h) =>
      h.id === JACKALS && h.drive ? { ...h, drive: { ...h.drive, heavy } } : h,
    ),
  }));
  return { ...by, content: { ...by.content, maps } };
};

describe('what the rifles leave behind', () => {
  it('is nothing: a win pays the same with them and without', () => {
    const won = (by: typeof ctx) => {
      const w = beside();
      const b = fight(w, 'party', [], false, undefined, by);
      return { w, guns: b.combatants.filter(armed).length };
    };
    const [with_, without] = [won(withRifles()), won(limited(6))];
    expect([with_.guns, without.guns]).toEqual([2, 0]);
    expect(with_.w).toEqual(without.w);
    expect(wastesWorldText(with_.w)).not.toContain(RIFLE);
  });

  it('is the rifles, for whoever is left at the camp to take up', () => {
    const by = withRifles();
    const w = beside();
    const gunners = ['veteran-gang-bruiser-1', 'veteran-gang-bruiser-2'];
    fight(w, 'enemy', gunners, true, {}, by);
    expect(w.hideouts[JACKALS]?.defendersLeft).toBe(4);
    const again = fight(w, 'enemy', [], true, {}, by);
    expect(again.combatants.filter(armed)).toHaveLength(2);
  });
});

describe('a save from before the camps had rifles', () => {
  const reload = (w: WastesWorld) => parseWastesWorld(wastesWorldText(w)) as WastesWorld;
  const atSaints = () => {
    const w = beside();
    const { col, row } = campOf(SAINTS).hideout;
    Object.assign(w, { position: { col, row }, leads: [SAINTS] });
    return w;
  };

  it('fights on with a raid already driven into, all who had come out against the crew', () => {
    const w = atSaints();
    w.encounter = {
      entry: 0,
      count: 10,
      hostile: true,
      scouted: false,
      caught: true,
      raid: SAINTS,
    };
    const b = beginFight(ctx, reload(w), createRng('old'));
    const all = [...b.combatants, ...(b.waves ?? []).flatMap((x) => x.combatants)].filter(
      (c) => c.side === 'enemy' && c.kind === 'npc',
    );
    expect(all).toHaveLength(10);
    expect(all.filter(armed)).toHaveLength(2);
  });

  it('keeps a half-raided camp’s defenders, and arms two of those left', () => {
    const w = atSaints();
    w.hideouts = { [SAINTS]: { taken: false, defendersLeft: 3, ran: false, wrecked: true } };
    const back = reload(w);
    expect(back.hideouts).toEqual(w.hideouts);
    back.encounter = { entry: 0, count: 3, hostile: true, scouted: false, caught: true };
    back.encounter.raid = SAINTS;
    const b = beginFight(ctx, back, createRng('half'));
    const later = (b.waves ?? []).flatMap((x) => x.combatants);
    expect([...b.combatants, ...later].filter(armed)).toHaveLength(2);
  });
});
