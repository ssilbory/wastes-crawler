import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { leaveRig } from '../../src/game/cwn/wastes/leave.ts';
import { stow } from '../../src/game/cwn/wastes/magic-items.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import {
  crewRows,
  crewSummary,
  crewTabs,
  hackCrew,
  hudCrew,
  hudVehicles,
  magicCrew,
  strainedOf,
  stripFits,
  toSpend,
  townTabs,
} from '../../src/render/campaign-view.ts';
import { createRng } from '../../src/rules/rng.ts';
import { at, crew, withJob } from '../game/cwn/jobs/helpers.ts';
import { graced, mage, summoner } from '../game/cwn/mage-fixture.ts';
import { ctx, operator, tinyCtx } from '../game/cwn/wastes/helpers.ts';
import { drone, inTown, shop, tech } from '../game/cwn/wastes/mod-helpers.ts';
import { withCaptive } from '../game/cwn/wastes/passenger-helpers.ts';
import { townCtx } from '../game/cwn/wastes/town.ts';

const spent = { skillPoints: 0, pendingFoci: 0, pendingEdges: 0 };
const keys = (tabs: { key: string }[]) => tabs.map((t) => t.key);
const due = (tabs: { key: string; due: string | null }[], key: string) =>
  tabs.find((t) => t.key === key)?.due;

describe('the town page’s tabs', () => {
  it('are only what the town offers', () => {
    const w = crew();
    expect(keys(townTabs(ctx, at(w, 'gate-nine'), 0))).toEqual(
      expect.arrayContaining(['jobs', 'leads']),
    );
    expect(keys(townTabs(ctx, w, 1)).at(-1)).toBe('recruit');
    expect(keys(townTabs(ctx, at(crew(), 'transit-hub'), 0))).not.toContain('guards');
    const t = inTown([tech('a', 1)]);
    expect(keys(townTabs(townCtx, t, 0))).toEqual(['trade', 'doc', 'guards']);
    t.position = { col: 1, row: 1 };
    expect(keys(townTabs(townCtx, t, 0))).not.toContain('doc');
  });

  it('mark pay to collect, and someone the doc could treat', () => {
    const w = at(crew(), 'gate-nine');
    const c = withJob({ objectives: [{ kind: 'kill', rung: 'razor', text: 'Beat her.' }] });
    expect(due(townTabs(c, w, 0), 'jobs')).toBeNull();
    w.quests['odd-job'] = { status: 'ready', step: 1, acceptedDay: 1 };
    expect(due(townTabs(c, w, 0), 'jobs')).toBe('pay to collect');
    const t = inTown([tech('a', 1)]);
    expect(due(townTabs(townCtx, t, 0), 'doc')).toBeNull();
    t.frail = [{ id: 'a', tried: true }];
    expect(due(townTabs(townCtx, t, 0), 'doc')).toBeNull();
    t.infected = ['a'];
    expect(due(townTabs(townCtx, t, 0), 'doc')).toBe('someone to treat');
  });
});

describe('the crew page’s tabs', () => {
  const plain = () => {
    const w = shop([
      operator('a', { ...spent, programs: [], inventory: [], foci: [], skills: {} }),
    ]);
    return w;
  };

  it('are the crew, the rig, the garage, and what else there is to see', () => {
    const w = plain();
    expect(crewTabs(tinyCtx, w)).toEqual(
      ['Crew', 'Rig', 'Garage'].map((label) => ({ key: label.toLowerCase(), label, due: null })),
    );
    w.crew = [operator('a', { ...spent, drones: [drone()] })];
    w.strain = { a: 1 };
    w.rig.mods = ['augmented-armor'];
    w.stash.paydata = [{ site: 'x', value: 5 }];
    const tabs = crewTabs(tinyCtx, w);
    expect(keys(tabs)).toEqual(['crew', 'magic', 'hacking', 'rig', 'garage', 'drones', 'upkeep']);
    expect(due(tabs, 'upkeep')).toBe('a mod without upkeep');
    expect(due(tabs, 'magic')).toBeNull();
  });

  it('mark level ups, then Frailty someone here could treat', () => {
    const w = plain();
    const [a] = w.crew as [WastesWorld['crew'][number]];
    w.frail = [{ id: 'a', tried: false }];
    expect(due(crewTabs(tinyCtx, w), 'crew')).toBeNull();
    const medic = {
      skills: { heal: 1 },
      foci: [{ id: 'healer', level: 1 }],
      inventory: [{ kind: 'gear' as const, id: 'kit-medkit', quantity: 1 }],
    };
    w.crew.push(operator('b', { ...spent, ...medic }));
    expect(due(crewTabs(tinyCtx, w), 'crew')).toBe('someone to treat');
    a.skillPoints = 2;
    expect(due(crewTabs(tinyCtx, w), 'crew')).toBe('level ups');
  });

  it('mark magic to identify, paydata with a buyer here, and nothing for mods kept up', () => {
    const w = Object.assign(plain(), { magic: true });
    stow(tinyCtx, w, 'ward-luck-1', true);
    expect(due(crewTabs(tinyCtx, w), 'magic')).toBeNull();
    stow(tinyCtx, w, 'ward-luck-1', false);
    expect(due(crewTabs(tinyCtx, w), 'magic')).toBe('something to identify');
    w.stash.paydata = [{ site: 'x', value: 5 }];
    w.position = { col: 3, row: 2 };
    expect(due(crewTabs(tinyCtx, w), 'hacking')).toBeNull();
    w.position = { col: 3, row: 1 };
    expect(due(crewTabs(townCtx, w), 'hacking')).toBe('paydata to sell');
    const kept = shop([tech('a', 3, { ...spent, skills: { drive: 3 } })]);
    kept.rig.mods = ['augmented-armor'];
    expect(due(crewTabs(tinyCtx, kept), 'upkeep')).toBeNull();
  });
});

describe('who a tab is about', () => {
  it('is whoever has magic, or is strained or infected', () => {
    const casters = [mage({ id: 'm' }), summoner({ id: 's' }), graced([], { id: 'g' })];
    const w = newWastesWorld(
      tinyCtx,
      [...casters, operator('a'), operator('b'), operator('c')],
      createRng('m'),
      true,
    );
    w.strain = { a: 1, c: 0 };
    w.infected = ['b'];
    expect(strainedOf(w).map((o) => o.id)).toEqual(['a', 'b']);
    expect(magicCrew(w).map((o) => o.id)).toEqual(['m', 's', 'g', 'a', 'b']);
  });

  it('is whoever could hack, and everyone at a codesmith', () => {
    const none = { programs: [], inventory: [] };
    const deck = { kind: 'deck' as const, id: 'scrap-deck', quantity: 1 };
    const w = shop([operator('a', none), operator('b', { ...none, inventory: [deck] })]);
    expect(hackCrew(tinyCtx, w).map((o) => o.id)).toEqual(['b']);
    w.position = { col: 3, row: 1 };
    expect(hackCrew(townCtx, w)).toHaveLength(2);
  });
});

describe('the crew’s rows and the status bar', () => {
  it('give each operator’s level, hit points, ills, and picks, then the passengers', () => {
    const w = withCaptive(
      newWastesWorld(
        ctx,
        [
          operator('a', { ...spent, level: 2, hp: 9, maxHp: 10 }),
          operator('b', {
            level: 1,
            hp: 2,
            maxHp: 10,
            skillPoints: 1,
            pendingFoci: 1,
            pendingEdges: 1,
          }),
        ],
        createRng('c'),
      ),
    );
    w.frail = [{ id: 'b', tried: false }];
    w.infected = ['b'];
    const rows = crewRows(ctx, w);
    expect(rows.map((r) => r.line)).toEqual([
      'a, level 2 · 9/10 HP',
      'b, level 1 · 2/10 HP · Frail · Infected · 1 skill points, 1 Focus pick, an Edge pick',
      expect.stringMatching(/^Captured water hauler, passenger · \d+\/\d+ HP$/),
    ]);
    expect(rows.at(-1)?.key).toMatch(/^passenger-/);
    expect(toSpend(operator('c', { ...spent, skillPoints: 3 }))).toBe('3 skill points');
    const members = hudCrew(w);
    expect(members).toEqual([
      { id: 'a', text: 'a 9/10', hurt: false, place: null },
      { id: 'b', text: 'b 2/10 Frail Infected', hurt: true, place: null },
    ]);
    expect(crewSummary(members)).toBe('Crew 2, 1 hurt');
    expect(crewSummary(members.slice(0, 1))).toBe('Crew 1');
  });

  it('give the rig’s hit points, but not to a party on foot', () => {
    const w = crew();
    const [rig] = hudVehicles(ctx, w);
    expect(rig).toEqual({ id: 'rig', text: `Rig ${w.rig.hp}/${w.rig.hp}`, hurt: false });
    w.rig.hp = 1;
    expect(leaveRig(ctx, w, { stay: [] })).toBeNull();
    expect(hudVehicles(ctx, w)).toEqual([]);
  });
});

describe('a split crew’s pages', () => {
  it('show everyone with their place, and work on those here', () => {
    const w = shop([tech('a', 1), tech('b', 1), tech('c', 1)]);
    expect(leaveRig(tinyCtx, w, { stay: ['b', 'c'] })).toBeNull();
    expect(crewRows(tinyCtx, w).map((r) => r.line.includes('at the rig'))).toEqual([
      false,
      true,
      true,
    ]);
    const members = hudCrew(w);
    expect(members[1]?.text).toMatch(/^b \d+\/\d+, at the rig$/);
    expect(crewSummary(members)).toBe('Crew 3, 2 at the rig');
    w.strain = { a: 1, b: 1 };
    expect(strainedOf(w).map((o) => o.id)).toEqual(['a']);
  });

  it('keep the tabs of what is in the rig, and ask for no doctor for those there', () => {
    const w = inTown([tech('a', 1), tech('b', 1)]);
    expect(leaveRig(townCtx, w, { stay: ['b'] })).toBeNull();
    w.frail = [{ id: 'b', tried: false }];
    w.infected = ['b'];
    expect(due(townTabs(townCtx, w, 0), 'doc')).toBeNull();
    w.infected = ['a'];
    expect(due(townTabs(townCtx, w, 0), 'doc')).toBe('someone to treat');
    w.infected = [];
    w.stash.magic = [{ uid: 'm', item: 'x', identified: false, charges: null, linked: null }];
    const tabs = crewTabs(townCtx, w);
    expect([keys(tabs).includes('magic'), due(tabs, 'magic')]).toEqual([true, null]);
  });
});

describe('the crew strip', () => {
  it('shows a card each only while they fit a fifth of the window', () => {
    const desk = { width: 1260, window: 720, rem: 15, phone: false };
    expect(stripFits(8, desk)).toBe(true);
    expect(stripFits(40, desk)).toBe(false);
    const phone = { width: 380, window: 844, rem: 15, phone: true };
    expect(stripFits(6, phone)).toBe(true);
    expect(stripFits(16, phone)).toBe(false);
    expect(stripFits(1, { width: 10, window: 100, rem: 19, phone: true })).toBe(true);
  });
});
