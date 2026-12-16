import { describe, expect, it } from 'vitest';
import type { OperatorItem } from '../../../../src/data/schemas/cwn/index.ts';
import { bedRest, treatFrailty } from '../../../../src/game/cwn/wastes/clinic.ts';
import { removeMod } from '../../../../src/game/cwn/wastes/garage.ts';
import { darkenArts, learnArt } from '../../../../src/game/cwn/wastes/graced.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { castHealInjury, castMendMachine } from '../../../../src/game/cwn/wastes/magic.ts';
import { buySupplies, sell } from '../../../../src/game/cwn/wastes/market.ts';
import { cancelProject, startProject } from '../../../../src/game/cwn/wastes/mod-projects.ts';
import { upkeepPlan } from '../../../../src/game/cwn/wastes/mod-upkeep.ts';
import { payFor, payFromStash } from '../../../../src/game/cwn/wastes/money.ts';
import { callSpirit, dispelSpirit, ritualSummon } from '../../../../src/game/cwn/wastes/spirits.ts';
import { atRig, transferBlock } from '../../../../src/game/cwn/wastes/storage.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { graced, summoner } from '../mage-fixture.ts';
import { operator, tinyCtx } from './helpers.ts';
import { gearOf, inTown, modded, shop, tech } from './mod-helpers.ts';
import { away, calm, dice, splitCrew } from './split-helpers.ts';
import { townCtx } from './town.ts';

describe('a purse for each group', () => {
  it('pays a running cost from both, the rig’s first, all or nothing', () => {
    const w = splitCrew(['c']);
    w.stash.scrap = 2;
    away(w).finds.scrap = 4;
    const { bullet, scrap } = calm.content.currency;
    expect(payFromStash(calm, w, 90 * bullet + 5 * scrap)).toBe(true);
    expect([w.stash.bullets, away(w).bullets, w.stash.scrap, away(w).finds.scrap]).toEqual([
      0, 0, 0, 1,
    ]);
    expect(payFromStash(calm, w, 2 * scrap)).toBe(false);
    expect(away(w).finds.scrap).toBe(1);
  });

  it('pays credits from those in town only', () => {
    const w = splitCrew(['b']);
    w.crew = w.crew.map((o) => ({ ...o, cash: 50 }));
    expect(payFor(calm, w, 120, 'credits')).toBe("that's $120, and the crew has $100");
    expect(payFor(calm, w, 70, 'credits')).toBeNull();
    expect(w.crew.map((o) => o.cash)).toEqual([0, 50, 30]);
  });

  it('buys and sells with what the party carries', () => {
    const w = inTown([operator('a'), operator('b')]);
    w.stash.bullets = 5000;
    expect(leaveRig(townCtx, w, { stay: ['b'], bullets: 0 })).toBeNull();
    const rifle: OperatorItem | undefined = w.crew[0]?.inventory.find((i) => i.kind === 'weapon');
    if (!rifle) throw new Error('no rifle');
    expect(sell(townCtx, w, 'b', rifle.kind, rifle.id, 'scrap')).toBe('b is with the rig');
    expect(sell(townCtx, w, 'a', rifle.kind, rifle.id, 'scrap')).toBeNull();
    expect(away(w).finds.scrap).toBeGreaterThan(0);
    away(w).finds.scrap = 0;
    expect(buySupplies(townCtx, w, 20, 'bullets')).toMatch(/and the party carries 0$/);
    expect(w.stash.bullets).toBe(5000);
  });
});

describe('work that needs the rig, or someone who isn’t there', () => {
  it('says where the rig or they are', () => {
    const w = splitCrew(['c']);
    const here = 'the rig is parked here: get back in first';
    expect(removeMod(calm, w, 'x', dice())).toBe(here);
    expect(castMendMachine(calm, w, dice(), 'a', 99)).toBe(here);
    expect(castMendMachine(calm, w, dice(), 'c', 99)).toBe('c is with the rig');
    expect(castHealInjury(calm, w, dice(), 'a', 'c')).toBe('c is with the rig');
    expect(ritualSummon(calm, w, 'c', 'x')).toBe('c is with the rig');
    expect([transferBlock(w, 'c'), transferBlock(w, 'a'), atRig(w)]).toEqual([
      'c is with the rig.',
      null,
      false,
    ]);
  });

  it('treats no one’s Frailty from afar, and takes no pay for it', () => {
    const w = inTown([operator('a'), operator('b')]);
    w.frail = [{ id: 'b', tried: false }];
    leaveRig(townCtx, w, { stay: ['b'] });
    away(w).finds.scrap = 100_000;
    expect(treatFrailty(townCtx, w, dice(), 'b', 'scrap')).toBe('b is with the rig');
    expect([away(w).finds.scrap, w.frail]).toEqual([100_000, [{ id: 'b', tried: false }]]);
  });

  it('leaves the arts of a Graced with the other group alone', () => {
    const gil = graced(['brazen-thews'], { id: 'g', name: 'Gil', level: 3 });
    const w = newWastesWorld(tinyCtx, [gil, operator('a')], dice(), true);
    const arts = w.crew[0]?.arts;
    leaveRig(tinyCtx, w, { stay: ['g'] });
    expect(learnArt(tinyCtx, w, 'g', 'spiritbane')).toBe('Gil is with the rig');
    expect(darkenArts(tinyCtx, w, 'g', ['brazen-thews'])).toBe('Gil is with the rig');
    expect(w.crew[0]?.arts).toEqual(arts);
  });

  it('neither calls nor dispels the spirit of a summoner with the other group', () => {
    const wolf = { id: 'wolf', name: 'Wolf', form: 'physical-form-i', powers: ['violent-will'] };
    const sum = summoner({ id: 's', name: 'Sal', level: 3, designs: [wolf] });
    const w = newWastesWorld(tinyCtx, [sum, operator('a')], dice(), true);
    expect(ritualSummon(tinyCtx, w, 's', 'wolf')).toBeNull();
    leaveRig(tinyCtx, w, { stay: ['s'] });
    expect(callSpirit(w, 'spirit-1', false)).toBe('Sal is with the rig');
    expect(dispelSpirit(w, 'spirit-1')).toBe('Sal is with the rig');
    expect(w.spirits).toMatchObject([{ id: 'spirit-1', called: true }]);
  });

  it('claims no cure when the party on bed rest turns', () => {
    const rest = (stay: string[]) => {
      const w = inTown([operator('a'), operator('b')]);
      w.frail = ['a', 'b'].map((id) => ({ id, tried: false }));
      w.infected = ['a', 'b'].filter((id) => !stay.includes(id));
      leaveRig(townCtx, w, { stay });
      expect(bedRest(townCtx, w, dice())).toBeNull();
      expect(w.log.join()).not.toContain('bed rest');
      return w;
    };
    const w = rest(['b']);
    expect([w.away, w.over, w.frail]).toEqual([null, false, [{ id: 'b', tried: false }]]);
    expect(rest([]).over).toBe(true);
  });

  it('cures only those on bed rest', () => {
    const w = inTown([operator('a'), operator('b')]);
    w.frail = [
      { id: 'a', tried: false },
      { id: 'b', tried: false },
    ];
    leaveRig(townCtx, w, { stay: ['b'] });
    expect(bedRest(townCtx, w, dice())).toBeNull();
    expect(w.frail).toEqual([{ id: 'b', tried: false }]);
    expect(w.log.at(-1)).toContain('cures the party');
    expect(bedRest(townCtx, w, dice())).toBe('no one is Frail');
  });
});

describe('mods with the crew split', () => {
  it('can’t be called off on gear that is with the other group', () => {
    const w = shop([tech('a', 3), tech('b', 3)]);
    const { place } = gearOf(w, 'b', 'armor');
    expect(startProject(tinyCtx, w, place, 'active-response', 'scrap')).toBeNull();
    leaveRig(tinyCtx, w, { stay: ['b'] });
    const serial = w.modProjects[0]?.serial as string;
    expect(cancelProject(tinyCtx, w, serial)).toBe('b is with the rig');
  });

  it('are kept up by the techs with them, the rig’s by those who stayed', () => {
    const drives = { skills: { drive: 1 } };
    const gun = (n: number) => modded('rifle', `r${n}`, [{ id: 'customized', seq: n }]);
    const w = shop([tech('a', 1, drives), tech('b', 1, drives), tech('c', null)]);
    w.crew = w.crew.map((o, n) => ({ ...o, inventory: [gun(n + 1)] }));
    w.rig.mods = ['engine-1'];
    leaveRig(tinyCtx, w, { stay: ['b'] });
    const plan = upkeepPlan(tinyCtx, w);
    expect(plan.mods.map((m) => [m.name, m.tech])).toEqual([
      ['Engine I', 'b'],
      ['Customized', 'a'],
      ['Customized', 'b'],
      ['Customized', 'a'],
    ]);
    expect(plan.techs.map((t) => [t.id, t.used])).toEqual([
      ['b', 2],
      ['a', 2],
    ]);
  });

  it('lapse on a parked rig with no one in it', () => {
    const w = shop([tech('a', 1, { skills: { drive: 1 } })]);
    w.rig.mods = ['engine-1'];
    leaveRig(tinyCtx, w, { stay: [] });
    expect(upkeepPlan(tinyCtx, w).mods.map((m) => m.tech)).toEqual([null]);
  });
});
