import { describe, expect, it } from 'vitest';
import { loadCwnSrd, loadWastes } from '../src/data/cwn.ts';
import { groupProblems } from '../src/data/groups-check.ts';
import {
  GroupRulesSchema,
  WastesEncounterSchema,
  type WastesContent,
  type WastesRoadLine,
} from '../src/data/schemas/cwn/index.ts';

const cwn = loadCwnSrd();
const w = loadWastes();
const loot = { bullets: null, scrap: null, fuel: null };
const gang: WastesRoadLine = {
  kind: 'npc',
  id: 'veteran-gang-bruiser',
  count: 1,
  weight: 1,
  ...loot,
  leads: true,
  followers: [{ kind: 'npc', id: 'gang-member', count: 5, ...loot }],
};
const follower = (kind: WastesRoadLine['kind'], id: string, count = 1) => ({
  kind,
  id,
  count,
  ...loot,
});

/** What is wrong with the City Edge holding this line alone. */
function problems(patch: Partial<WastesRoadLine>, names = w.groups.names): string[] {
  const [map] = w.maps;
  if (!map) throw new Error('no maps');
  const broken: WastesContent = {
    ...w,
    maps: [{ ...map, encounters: [{ ...gang, ...patch }] }],
    groups: { ...w.groups, names },
  };
  return groupProblems(cwn, broken).map((p) => p.replace(/^city-edge: [\w-]+: /, ''));
}

describe('the shipped groups', () => {
  it('hold together, on every map', () => {
    expect(groupProblems(cwn, w)).toEqual([]);
    for (const m of w.maps)
      expect(m.encounters.filter((e) => e.followers && e.weight > 0).length).toBeGreaterThan(4);
  });

  it('bring one VR Enforcer with VR Shamblers, its older lines kept for older saves', () => {
    const lines = w.maps.flatMap((m) =>
      m.encounters.flatMap((e, entry) =>
        [e, ...(e.followers ?? [])].some((x) => x.id === 'vr-enforcer')
          ? [
              {
                at: `${m.id} ${entry}`,
                count: e.count,
                weight: e.weight,
                brings: e.followers?.map((f) => [f.id, f.count]),
              },
            ]
          : [],
      ),
    );
    const two = { count: 1, sides: 2, modifier: 0 };
    const shamblers = [['vr-shambler', { count: 1, sides: 2, modifier: 1 }]];
    expect(lines).toEqual([
      { at: 'dragon-wastes 4', count: two, weight: 0, brings: undefined },
      { at: 'dragon-wastes 24', count: 1, weight: 0, brings: undefined },
      { at: 'dragon-wastes 33', count: 1, weight: 2, brings: shamblers },
    ]);
  });
});

describe('the groups check', () => {
  it('passes people with people and beasts, and machines with mindless foes', () => {
    expect(problems({})).toEqual([]);
    expect(problems({ followers: [follower('npc', 'vicious-guard-dog', 9)] })).toEqual([]);
    const drone = { kind: 'creature' as const, id: 'vr-drone', leads: undefined };
    expect(problems({ ...drone, followers: [follower('machine', 'feral-roach')] })).toEqual([]);
  });

  it('flags foes who wouldn’t come together, and too many of them', () => {
    const mixed = 'people never travel with machines or mindless foes';
    expect(problems({ followers: [follower('machine', 'feral-roach')] })).toEqual([mixed]);
    expect(problems({ followers: [follower('creature', 'zombie-dog')] })).toEqual([mixed]);
    expect(problems({ followers: [follower('npc', 'veteran-gang-bruiser')] })).toEqual([
      'a kind is listed twice',
    ]);
    const many = { ...follower('npc', 'gang-member'), count: { count: 2, sides: 4, modifier: 2 } };
    expect(problems({ followers: [many] })).toEqual(['up to 11 foes, more than 10']);
    const pack = { leads: undefined, followers: undefined, pack: true as const };
    expect(problems({ ...pack, count: 11 })).toEqual(['up to 11 foes, more than 10']);
    expect(problems({ ...pack, count: 10 })).toEqual([]);
  });

  it('flags groups in vehicles, leaders with no one to lead, and names for no one', () => {
    const ride = { model: 'car', fittings: [], weapons: [], crew: 2 };
    expect(problems({ ride })).toEqual(['foes in vehicles bring no group']);
    expect(problems({ followers: undefined })).toEqual(['a leader is one foe with followers']);
    expect(problems({ count: 2 })).toEqual(['a leader is one foe with followers']);
    expect(problems({}, { 'npc:nobody': { one: 'No One', many: 'No Ones' } })).toEqual([
      'groups/names: unknown npc:nobody',
    ]);
  });

  it('keeps groups to the road: a crawl or raid line takes no followers', () => {
    const line = { ...follower('npc', 'gang-member'), weight: 1 };
    const { followers } = gang;
    expect(WastesEncounterSchema.safeParse(line).success).toBe(true);
    expect(WastesEncounterSchema.safeParse({ ...line, followers }).success).toBe(false);
  });

  it('wants a full crew bigger than one that meets the main foe alone', () => {
    expect(GroupRulesSchema.safeParse(w.groups).success).toBe(true);
    expect(GroupRulesSchema.safeParse({ ...w.groups, aloneCrew: 6 }).success).toBe(false);
  });
});
