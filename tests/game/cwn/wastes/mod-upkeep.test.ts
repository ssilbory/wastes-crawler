import { describe, expect, it } from 'vitest';
import type { FittedMod, Operator, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { modTech } from '../../../../src/game/cwn/gear-mods.ts';
import { operatorSheet } from '../../../../src/game/cwn/sheet.ts';
import { modsOf } from '../../../../src/game/cwn/vehicle-mods.ts';
import { upkeepPlan } from '../../../../src/game/cwn/wastes/mod-upkeep.ts';
import { camp } from '../../../../src/game/cwn/wastes/travel.ts';
import { keptUp, upkeep } from '../../../../src/game/cwn/wastes/upkeep.ts';
import { canBuildMod, maintenanceScore } from '../../../../src/rules/cwn/mods.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { tinyCtx } from './helpers.ts';
import { drone, modded, shop, tech, tinker } from './mod-helpers.ts';

const gun = (n: number, mods: FittedMod[]) => modded('rifle', `r${n}`, mods);
const armed = (o: Operator, ...guns: ReturnType<typeof gun>[]): Operator => ({
  ...o,
  inventory: guns,
});
/** Who keeps each mod, oldest first. */
const keepers = (w: WastesWorld) =>
  upkeepPlan(tinyCtx, w).mods.map((m) => `${m.name}: ${m.tech ?? 'no one'}`);

describe('keeping up the rig’s and gear’s mods together (CWN 2.8.3; Sam’s calls)', () => {
  it('lapses the newest first past the techs’ room, rig mods from before counting oldest', () => {
    const w = shop([
      armed(
        tech('a', 1, { skills: { drive: 1 } }),
        gun(1, [{ id: 'customized', seq: 3 }]),
        gun(2, [
          { id: 'customized', seq: 1 },
          { id: 'autotargeting', seq: 2 },
        ]),
      ),
    ]);
    w.rig.mods = ['engine-1'];
    expect(keepers(w)).toEqual([
      'Engine I: a',
      'Customized: a',
      'Autotargeting: a',
      'Customized: no one',
    ]);
    expect(upkeepPlan(tinyCtx, w).techs).toEqual([{ id: 'a', name: 'a', capacity: 3, used: 3 }]);
    // A rig mod built since is newer than they are.
    w.rig.seq = [4];
    expect(keepers(w).at(-1)).toBe('Engine I: no one');
    expect([...keptUp(tinyCtx, w)]).toEqual([]);
  });

  it('leaves specialists free, giving a mod to the least-capable tech who could build it', () => {
    const w = shop([
      armed(tech('expert', 2), gun(1, [{ id: 'customized', seq: 1 }])),
      tech('novice', 1),
      tech('untrained', null),
    ]);
    expect(keepers(w)).toEqual(['Customized: novice']);
    w.crew = w.crew.filter((o) => o.id !== 'novice');
    expect(keepers(w)).toEqual(['Customized: expert']);
  });

  const tailored = (seq: number, i: number) => ({
    id: tinyCtx.data.cyberware[i]?.id as string,
    complication: null,
    mods: [{ id: 'tailored-interface', seq }],
  });
  const engine = (seq: number) => drone({ mods: [{ id: 'boosted-engine', seq }] });
  const guns = [1, 2, 3].map((n) => gun(n, [{ id: 'customized', seq: n }]));
  const lapsing = (w: WastesWorld) => keepers(w).filter((k) => k.endsWith('no one'));

  it('swaps mods between techs rather than lapse an older one', () => {
    const w = shop([
      armed(tech('driver', 1, { skills: { drive: 2 } }), ...guns),
      tech('medic', 1, { skills: { heal: 3 } }),
    ]);
    w.crew = w.crew.map((o) =>
      o.id === 'medic'
        ? { ...o, cyber: [4, 5, 6].map(tailored) }
        : { ...o, drones: [7, 8, 9, 10].map(engine) },
    );
    // The medic has the guns until the implants need her; the drones come too late for anyone.
    expect(lapsing(w)).toEqual(Array(4).fill('Boosted Engine: no one'));
    expect(keepers(w).slice(0, 3)).toEqual(Array(3).fill('Customized: driver'));
    expect(upkeepPlan(tinyCtx, w).techs.map((t) => t.used)).toEqual([3, 3]);
  });

  it('chains swaps through a third tech, and stops when nothing is gained', () => {
    const w = shop([
      { ...armed(tech('ace', 1, { skills: { drive: 2 } }), ...guns), drones: [engine(7)] },
      tech('hand', 1, { skills: { drive: 1 } }),
      { ...tech('medic', 1, { skills: { heal: 3 } }), cyber: [8, 9, 10, 11, 12].map(tailored) },
    ]);
    w.rig.mods = ['engine-1', 'chassis-1', 'drone-hub'];
    w.rig.seq = [4, 5, 6];
    // The drone needs the ace, who passes a rig mod to the hand, who passes a gun to the medic.
    expect(keepers(w)).toContain('Boosted Engine: ace');
    expect(keepers(w).filter((k) => k === 'Customized: medic')).toHaveLength(1);
    expect(lapsing(w)).toEqual(Array(3).fill('Tailored Interface: no one'));
    expect(upkeepPlan(tinyCtx, w).techs.map((t) => t.used)).toEqual([3, 3, 3]);
  });

  it('asks nothing for wrecked drones, and keeps up nothing it doesn’t know', () => {
    const w = shop([
      {
        ...armed(tech('a', 1), gun(1, [{ id: 'nope' }])),
        drones: [drone({ hp: 0, mods: [{ id: 'boosted-engine' }] })],
      },
    ]);
    w.rig.mods = ['gone'];
    expect(keepers(w)).toEqual(['gone: no one', 'nope: no one']);
  });

  it('counts the gear’s days without, and says when a mod lapses, recovers, and stops its item', () => {
    const w = shop([
      armed(tech('a', 0), gun(1, [{ id: 'customized', seq: 1, paid: 0 }, { id: 'nope' }])),
    ]);
    const mods = () => w.crew[0]?.inventory[0]?.mods;
    for (let i = 0; i < 7; i++) expect(camp(tinyCtx, w, createRng('c'))).toBeNull();
    expect(mods()).toEqual([
      { id: 'customized', seq: 1, paid: 0, days: 7 },
      { id: 'nope', days: 7 },
    ]);
    const said = (part: string) => w.log.filter((l) => l.includes(part));
    expect(said("No one can keep up a's Rifle's Customized; it stops working.")).toHaveLength(1);
    expect(said("A week without upkeep on its Customized stops a's Rifle.")).toHaveLength(1);
    w.crew = w.crew.map((o) => ({ ...o, skills: { fix: 1 } }));
    camp(tinyCtx, w, createRng('c'));
    expect(mods()).toEqual([
      { id: 'customized', seq: 1, paid: 0 },
      { id: 'nope', days: 8 },
    ]);
    expect(said("Customized on a's Rifle is kept up again, and works.")).toHaveLength(1);
  });

  it('says a rig mod works again only once no copy of it goes without', () => {
    const w = shop([tech('a', 1, { skills: { drive: 1 } })]);
    w.rig.mods = ['drone-hub', 'drone-hub', 'drone-hub', 'drone-hub'];
    upkeep(tinyCtx, w);
    upkeep(tinyCtx, w);
    expect(w.rig.backlog).toEqual({ 'drone-hub': 2 });
    const again = 'Drone Hub on the rig is kept up again, and works.';
    expect(w.log).not.toContain(again);
    w.rig.mods.pop();
    upkeep(tinyCtx, w);
    expect(w.rig.backlog).toEqual({});
    expect(w.log).toContain(again);
  });
});

/** What the rig's upkeep was before gear mods: each mod to the first tech in the crew with room. */
function firstWithRoom(w: WastesWorld): string[] {
  const all = modsOf(tinyCtx.data, tinyCtx.rules.vehicles);
  const room = w.crew.map((o) => {
    const m = operatorSheet(tinyCtx.data, tinyCtx.rules, o).modifiers;
    return maintenanceScore(m.int, m.con, o.skills.fix ?? null, modTech(o).tinker);
  });
  return w.rig.mods.flatMap((id, i) => {
    const mod = all.find((m) => m.id === id);
    const at = w.crew.findIndex(
      (o, k) => mod && (room[k] as number) > 0 && canBuildMod(modTech(o), mod),
    );
    if (at < 0) return [];
    room[at] = (room[at] as number) - 1;
    return [`${i}`];
  });
}

describe('a rig with no gear mods aboard', () => {
  it('keeps up exactly what it did before, for any crew and mods', () => {
    const rng = createRng('rigs');
    const ids = modsOf(tinyCtx.data, tinyCtx.rules.vehicles).map((m) => m.id);
    for (let n = 0; n < 60; n++) {
      const crew = Array.from({ length: rng.int(1, 4) }, (_, i) => {
        const skills = { drive: rng.int(0, 3) };
        const foci = rng.int(1, 3) === 1 ? [tinker(rng.int(1, 2))] : [];
        return tech(`o${i}`, rng.int(0, 3), { skills, foci });
      });
      const w = shop(crew);
      w.rig.mods = Array.from(
        { length: rng.int(1, 14) },
        () => ids[rng.int(0, ids.length - 1)] ?? '',
      );
      expect([...keptUp(tinyCtx, w)]).toEqual(firstWithRoom(w));
    }
  });
});
