import { describe, expect, it } from 'vitest';
import type {
  GroupCount,
  WastesRoadLine,
  WastesWorld,
} from '../../../../src/data/schemas/cwn/index.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import {
  foesText,
  groupFoes,
  groupKeys,
  groupText,
  rollGroup,
} from '../../../../src/game/cwn/wastes/groups.ts';
import { passDay } from '../../../../src/game/cwn/wastes/day.ts';
import { meet } from '../../../../src/game/cwn/wastes/meetings.ts';
import { nextFight } from '../../../../src/game/cwn/wastes/rig-fights.ts';
import { driveOff } from '../../../../src/game/cwn/wastes/road.ts';
import { readWastesSlot, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { scout } from '../../../../src/game/cwn/wastes/scout.ts';
import { step } from '../../../../src/game/cwn/wastes/travel.ts';
import { threatKey } from '../../../../src/game/cwn/wastes/threat.ts';
import type { WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { rigNightText } from '../../../../src/render/wastes-split.ts';
import { wastesHexInfo } from '../../../../src/render/wastes-info.ts';
import { foesForCrew } from '../../../../src/rules/cwn/wastes.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { ELITE, withGuard } from './guard-helpers.ts';
import { operator, tinyCtx } from './helpers.ts';
import { away, crewOut, dice, rough, splitCrew } from './split-helpers.ts';

// Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Mixed groups.
const none = { bullets: null, scrap: null, fuel: null };
const flat = (n: number) => ({ count: n, sides: 1, modifier: 0 });

/** A lieutenant leads four gang members and a dog. */
const GANG: WastesRoadLine = {
  kind: 'npc',
  id: 'gang-lieutenant-or-minor-boss',
  count: 1,
  weight: 1,
  bullets: flat(5),
  scrap: null,
  fuel: null,
  leads: true,
  followers: [
    { kind: 'npc', id: 'gang-member', count: 4, bullets: flat(2), scrap: flat(1), fuel: flat(1) },
    { kind: 'npc', id: 'vicious-guard-dog', count: 1, ...none },
  ],
};
/** Zombie dogs with a pack of cannibals, and no leader. */
const DEAD: WastesRoadLine = {
  kind: 'creature',
  id: 'zombie-dog',
  count: { count: 1, sides: 2, modifier: 1 },
  weight: 1,
  ...none,
  followers: [
    {
      kind: 'creature',
      id: 'cannibal-zombie',
      count: { count: 1, sides: 3, modifier: 2 },
      ...none,
    },
  ],
};
const PACK: WastesRoadLine = { ...DEAD, id: 'rage-zombie', count: 8, pack: true };
delete PACK.followers;

/** The rough test map, whose every hex and night brings this line. */
const bringing = (line: WastesRoadLine): WastesContext => ({
  ...rough,
  content: {
    ...rough.content,
    maps: rough.content.maps.map((m) => ({ ...m, encounters: [line] })),
  },
});
const gang = bringing(GANG);
const full = { count: 1, followers: [4, 1] };
const waiting = (n: GroupCount): NonNullable<WastesWorld['encounter']> => ({
  entry: 0,
  ...n,
  hostile: true,
  scouted: false,
  caught: false,
});
const six = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('a group sized to the crew', () => {
  it('is whole for a full crew, its main foe alone for two, and an even share between', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((n) => foesForCrew(4, n, 6, 2))).toEqual([
      0, 0, 0, 1, 2, 3, 4, 4,
    ]);
    expect([2, 3, 4, 5, 6, 7].map((n) => foesForCrew(5, n, 7, 2))).toEqual([0, 1, 2, 3, 4, 5]);
    expect([3, 4, 5].map((n) => foesForCrew(3, n, 6, 2))).toEqual([0, 1, 2]);
  });

  it('counts operators, against a bigger full crew with magic on', () => {
    const roll = (n: number, magic = false) =>
      rollGroup(tinyCtx, { magic }, GANG, n, scriptedRng([]));
    expect([2, 4, 6].map((n) => roll(n))).toEqual([
      { count: 1, followers: [0, 0] },
      { count: 1, followers: [2, 0] },
      full,
    ]);
    expect([6, 7].map((n) => roll(n, true))).toEqual([{ count: 1, followers: [3, 0] }, full]);
  });

  it('shrinks the main foes too when no one leads, to one at the least', () => {
    const roll = (n: number) => rollGroup(tinyCtx, { magic: false }, DEAD, n, scriptedRng([2, 3]));
    expect([1, 4, 6].map(roll)).toEqual([
      { count: 1, followers: [0] },
      { count: 1, followers: [2] },
      { count: 3, followers: [5] },
    ]);
    const pack = (n: number) => rollGroup(tinyCtx, { magic: false }, PACK, n, scriptedRng([]));
    expect([1, 3, 6].map(pack)).toEqual([{ count: 1 }, { count: 2 }, { count: 8 }]);
  });

  it('leaves a few of one kind as they are', () => {
    const few = { ...PACK, count: 3 };
    delete few.pack;
    expect(rollGroup(tinyCtx, { magic: false }, few, 1, scriptedRng([]))).toEqual({ count: 3 });
  });
});

describe('what a group is called', () => {
  it('names each kind once, with numbers past one and no one who stayed away', () => {
    expect(groupText(tinyCtx, GANG, full)).toBe(
      'Gang Lieutenant, 4 Gang Members, and Vicious Guard Dog',
    );
    expect(groupText(tinyCtx, DEAD, { count: 2, followers: [5] })).toBe(
      '2 Zombie Dogs and 5 Cannibal Zombies',
    );
    expect(groupKeys(GANG, { count: 1, followers: [2, 0] })).toEqual([
      'npc:gang-lieutenant-or-minor-boss',
      'npc:gang-member',
    ]);
  });

  it('is the kind’s own name when only one came', () => {
    const alone = { count: 1, followers: [0, 0] };
    expect(groupText(tinyCtx, GANG, alone)).toBe('1 × Gang Lieutenant or Minor Boss');
    expect(foesText(tinyCtx, GANG, alone)).toBe('Gang Lieutenant or Minor Boss');
    // A line met before its followers were counted brings none.
    expect(groupText(tinyCtx, GANG, { count: 1 })).toBe('1 × Gang Lieutenant or Minor Boss');
    expect(foesText(tinyCtx, GANG)).toBe('Gang Lieutenant or Minor Boss');
  });
});

describe('meeting a group', () => {
  it('counts each kind as met, and keeps the numbers through a save and a smaller crew', () => {
    const w = crewOut(six, gang);
    meet(gang, w, 0, false, scriptedRng([1, 1]));
    expect(w.encounter).toMatchObject({ entry: 0, ...full, hostile: true });
    expect(w.log.at(-1)).toBe(
      'Gang Lieutenant, 4 Gang Members, and Vicious Guard Dog move to attack.',
    );
    expect(Object.keys(w.foes)).toHaveLength(3);
    w.crew = w.crew.slice(0, 2);
    const slot = readWastesSlot(wastesWorldText(w));
    expect(slot).toMatchObject({ kind: 'world', world: { encounter: full } });
    const ids = beginFight(gang, w, dice())
      .combatants.filter((c) => c.side === 'enemy')
      .map((c) => c.id);
    expect(ids).toEqual([
      'gang-lieutenant-or-minor-boss-0',
      ...[0, 1, 2, 3].map((n) => `gang-member-${n}`),
      'vicious-guard-dog-0',
    ]);
  });

  it('sizes it to the party that meets it, hired guards aside', () => {
    const w = splitCrew(['e', 'f'], {}, withGuard(crewOut(six), 'g'));
    meet(gang, w, 0, false, scriptedRng([1, 1]));
    expect(w.encounter).toMatchObject({ count: 1, followers: [2, 0] });
  });

  it('weighs the whole group', () => {
    const w = crewOut(six, gang);
    w.encounter = waiting(full);
    const key = threatKey(w);
    w.encounter = waiting({ count: 1, followers: [3, 1] });
    expect(threatKey(w)).not.toBe(key);
  });

  it('gets a shot from each of them at a rig that drives off', () => {
    const w = crewOut(six, gang);
    w.encounter = waiting({ count: 1, followers: [2, 0] });
    expect(driveOff(gang, w, dice())).toBeNull();
    const shots = w.log.filter((l) => /^Gang (Lieutenant|Member).* (hits|misses|scores)/.test(l));
    expect(shots).toHaveLength(3);
  });
});

describe('a group’s leader', () => {
  it('leads that fight alone, by the part their kind plays or what they carry', () => {
    const foes = (line: WastesRoadLine, n: GroupCount) => groupFoes(tinyCtx, line, n, 'close');
    expect(foes(GANG, full).map((c) => c.leads)).toEqual([true, ...Array(5).fill(undefined)]);
    expect(foes(DEAD, { count: 2, followers: [3] }).some((c) => c.leads)).toBe(false);
    // A summoner leads, not the spirits who come with them.
    const summoner = { ...GANG, kind: 'creature' as const, id: 'street-summoner' };
    const led = foes(summoner, full).filter((c) => c.leads);
    expect(led.map((c) => c.id)).toEqual(['street-summoner-0']);
  });
});

/** Everyone on the other side falls, and the crew wins. */
function win(ctx: WastesContext, w: WastesWorld): void {
  const b = beginFight(ctx, w, dice());
  for (const c of b.combatants) if (c.side === 'enemy') Object.assign(c, { status: 'dead', hp: 0 });
  b.winner = 'party';
  endFight(ctx, w, b, dice('after'));
}

describe('a group beaten', () => {
  it('leaves each kind’s own loot, and counts each as beaten', () => {
    const w = crewOut(six, gang);
    const { bullets, scrap } = w.stash;
    w.rig.spare = 0;
    w.encounter = waiting(full);
    win(gang, w);
    expect(w.stash).toMatchObject({ bullets: bullets + 5 + 4 * 2, scrap: scrap + 4 });
    expect(w.rig.spare).toBe(4);
    expect(Object.values(w.foes)).toEqual(Array(3).fill({ met: 1, beaten: 1 }));
  });
});

describe('a group at a parked rig', () => {
  it('is sized to those who stayed, and told by name in the morning', () => {
    const w = splitCrew(['c', 'd', 'e', 'f'], {}, crewOut(six));
    passDay(gang, w, dice());
    expect(away(w).rigEncounter).toMatchObject({ count: 1, followers: [2, 0], group: 'rig' });
    const came = 'Gang Lieutenant and 2 Gang Members';
    expect(w.log).toContain(`${came} come at the parked rig in the night.`);
    expect(rigNightText(gang, w)).toBe(`${came} came at the rig in the night.`);
    const slot = readWastesSlot(wastesWorldText(w));
    expect(slot).toMatchObject({ world: { away: { lastNight: away(w).lastNight } } });
  });

  it('is told by number when it is a pack', () => {
    const pack = bringing({ ...PACK, kind: 'npc', id: 'gang-member' });
    const w = splitCrew(['c', 'd', 'e', 'f'], {}, crewOut(six));
    passDay(pack, w, dice());
    expect(rigNightText(pack, w)).toBe('4 × Gang Member came at the rig in the night.');
  });

  it('comes as its main foe alone for guards alone', () => {
    const w = splitCrew(['g'], {}, withGuard(crewOut(six), 'g'));
    passDay(gang, w, dice());
    expect(rigNightText(gang, w)).toMatch(/^Gang Lieutenant or Minor Boss came at the rig/);
  });

  /** Guards alone at the rig, with a group there. */
  const guarded = (ids: readonly string[], hp: number) => {
    const w = splitCrew(
      ids,
      {},
      ids.reduce((x, id) => withGuard(x, id, { type: ELITE }), crewOut(six)),
    );
    for (const p of w.passengers) p.hp = hp;
    away(w).rigEncounter = { ...waiting({ count: 1, followers: [2, 0] }), group: 'rig' };
    away(w).lastNight = { event: 'attacked', entry: 0, fuel: 0, bullets: 0, scrap: 0 };
    nextFight(gang, w, dice());
    expect(away(w).lastNight?.came).toEqual({ count: 1, followers: [2, 0] });
    return w;
  };
  const them = 'Gang Lieutenant and 2 Gang Members';

  it('is stripped kind by kind by guards who beat it, but for its fuel', () => {
    // One gang member runs.
    const w = guarded(['g', 'h', 'i', 'j'], 30);
    expect(w.log.at(-1)).toMatch(
      new RegExp(`^g, h, i, j beat ${them} at the rig, and put by 7 bullets and 1 scrap\\.`),
    );
    expect(w.foes['npc:gang-member']).toEqual({ met: 1, beaten: 1 });
  });

  it('is still told by name when it beats them', () => {
    const w = guarded(['g'], 1);
    expect(w.log.join(' ')).toContain(`g lost the rig to ${them}. Dead: g.`);
    expect(rigNightText(gang, w)).toContain(`${them} came at the rig in the night, and beat the`);
    expect(w.foes['npc:gang-member']).toBeUndefined();
  });
});

describe('a group seen by a drone', () => {
  const drone = {
    model: 'hummingbird',
    fittings: [],
    weapons: [],
    hp: 1,
    mods: [],
    focusGear: false,
  };
  const seen = (ctx = gang) => {
    const w = crewOut(six, ctx);
    w.crew[0] = operator('a', { foci: [], drones: [drone] });
    expect(scout(ctx, w, 'a', 0, dice())).toBeNull();
    return w;
  };
  const spot = (key: string) => {
    const [col, row] = key.split(',').map(Number) as [number, number];
    return { col, row };
  };

  it('is counted then, and is just as many when the crew gets there', () => {
    const w = seen();
    const [key, line] = nth(Object.entries(w.scouted), 0);
    expect(line).toBe(0);
    expect(w.scoutedGroups[key]).toEqual(full);
    const name = 'Gang Lieutenant, 4 Gang Members, and Vicious Guard Dog';
    expect(w.log.at(-1)).toContain(`${name} at ${key}`);
    expect(wastesHexInfo(gang, w, spot(key)).lines).toContain(`Scouted: ${name} waiting`);
    w.crew = w.crew.slice(0, 3);
    expect(step(gang, w, spot(key), dice())).toBeNull();
    expect(w.encounter).toMatchObject({ ...full, scouted: true });
    expect([w.scouted[key], w.scoutedGroups[key]]).toEqual([undefined, undefined]);
  });

  it('is counted when it is a pack, too, and met as counted by a smaller party', () => {
    const pack = bringing(PACK);
    const w = seen(pack);
    const [key] = nth(Object.entries(w.scouted), 0);
    expect(w.scoutedGroups[key]).toEqual({ count: 8 });
    expect(w.log.at(-1)).toContain(`8 × Rage Zombie at ${key}`);
    expect(wastesHexInfo(pack, w, spot(key)).lines).toContain('Scouted: 8 × Rage Zombie waiting');
    w.crew = w.crew.slice(0, 3);
    expect(step(pack, w, spot(key), dice())).toBeNull();
    expect(w.encounter).toMatchObject({ count: 8, scouted: true });
  });

  it('is not counted when it is a few of one kind', () => {
    const w = seen(rough);
    expect(w.scoutedGroups).toEqual({});
    expect(w.log.at(-1)).toMatch(/scouts ahead: Unaffiliated Street Thug at /);
  });

  it('is forgotten with the day', () => {
    const w = seen();
    passDay(gang, w, dice());
    expect(w.scoutedGroups).toEqual({});
  });
});
