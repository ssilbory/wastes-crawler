import { describe, expect, it } from 'vitest';
import { nth } from './game/cwn/combat/helpers.ts';
import {
  loadCwnSrd,
  loadCyberRules,
  loadDroneRules,
  loadMagicRules,
  loadVehicleRules,
  loadWastes,
  withHouseMagic,
  SHIPPED_CWN,
  SHIPPED_CYBER_RULES,
  SHIPPED_DRONE_RULES,
  SHIPPED_VEHICLE_RULES,
  SHIPPED_WASTES,
} from '../src/data/cwn.ts';
import {
  cyberRulesProblems,
  droneRulesProblems,
  vehicleRulesProblems,
  wastesProblems,
} from '../src/data/cwn-check.ts';
import {
  CwnSchemas,
  CyberRulesSchema,
  DroneRulesSchema,
  VehicleRulesSchema,
  WastesContentSchema,
} from '../src/data/schemas/cwn/index.ts';
import { cwnCrossReferenceErrors } from '../tools/srd-extract/cwn/index.ts';
import { parseBackgroundEntry, parseBonusSkills } from '../tools/srd-extract/cwn/character.ts';
import { parseNpcWeapon } from '../tools/srd-extract/cwn/npcs.ts';
import {
  CwnText,
  namedLines,
  parseAmount,
  parseDollars,
  parseRange,
  parseShock,
  parseTrauma,
} from '../tools/srd-extract/cwn/text.ts';
import { duplicateIdErrors } from '../tools/srd-extract/output.ts';

const cwn = loadCwnSrd();
const d = (count: number, sides: number, modifier = 0) => ({ count, sides, modifier });

describe('data/cwn-srd', () => {
  it.each(Object.keys(CwnSchemas) as (keyof typeof CwnSchemas)[])('%s parses to itself', (name) => {
    expect(CwnSchemas[name].parse(SHIPPED_CWN[name])).toStrictEqual(SHIPPED_CWN[name]);
  });

  it('has the expected record counts and no duplicate ids', () => {
    expect(Object.fromEntries(Object.entries(cwn).map(([k, v]) => [k, v.length]))).toEqual({
      skills: 21,
      edges: 17,
      foci: 25,
      backgrounds: 20,
      'gear-budgets': 10,
      armor: 14,
      'armor-mods': 11,
      weapons: 40,
      'weapon-mods': 13,
      gear: 27,
      cyberware: 80,
      'cyberware-mods': 10,
      'install-tiers': 5,
      complications: 12,
      'chrome-syndromes': 12,
      drones: 9,
      'drone-fittings': 30,
      'drone-mods': 8,
      vehicles: 10,
      'vehicle-fittings': 25,
      'vehicle-mods': 13,
      cyberdecks: 7,
      'program-subjects': 12,
      'program-verbs': 24,
      demons: 8,
      watchdogs: 5,
      servers: 6,
      npcs: 26,
      spells: 27,
      overcasting: 6,
      'spirit-forms': 6,
      'spirit-powers': 28,
      'graced-arts': 19,
      'art-points': 10,
    });
    expect(duplicateIdErrors(cwn)).toEqual([]);
  });

  it('matches hand-checked magic (6.1.3, 6.2.7, 6.2.8, 6.3.1)', () => {
    const spell = (id: string) => cwn.spells.find((s) => s.id === id);
    expect(spell('arson')).toMatchObject({ effort: ['day'], duration: 'instant' });
    expect(spell('emotion')?.effort).toEqual(['scene', 'day']);
    expect(spell('illumination')?.effort).toEqual(['none']);
    expect(spell('curse')?.duration).toBe('round-per-level');
    expect(spell('far-senses')?.duration).toBe('concentration');
    expect(spell('blast')?.text).toMatch(/1d6 damage per level/);
    expect(cwn.overcasting.map((o) => [o.min, o.max])).toEqual([
      [null, 1],
      [2, 4],
      [5, 8],
      [9, 15],
      [16, 19],
      [20, null],
    ]);
    expect(cwn['spirit-forms'].find((f) => f.id === 'physical-form-ii')).toMatchObject({
      kind: 'physical',
      tier: 2,
      hitDice: 4,
      attack: 5,
      damage: d(1, 10, 2),
      shock: { damage: 2, maxAc: 15 },
      minLevel: 5,
    });
    expect(cwn['spirit-forms'].find((f) => f.id === 'spirit-form-i')).toMatchObject({
      ac: 10,
      attack: null,
      damage: null,
      shock: null,
    });
    expect(cwn['spirit-powers'].find((p) => p.id === 'violent-will')?.text).toMatch(/hit dice \+1/);
    expect(cwn['graced-arts'].find((a) => a.id === 'alacrity-basic')?.cost).toBe(2);
    expect(cwn['graced-arts'].find((a) => a.id === 'skin-of-steel')?.cost).toBe(2);
    expect(cwn['art-points'].reduce((s, l) => s + l.points, 0)).toBe(11);
    const bonus = (id: string) => cwn.edges.find((e) => e.id === id)?.bonusSkills;
    expect(bonus('spellcaster')).toEqual([{ kind: 'skill', skill: 'cast' }]);
    expect(bonus('summoner')).toEqual([{ kind: 'skill', skill: 'summon' }]);
    expect(bonus('graced')).toEqual([]);
  });

  it('matches hand-checked character options (1.2.3, 1.5.2, 1.6.1)', () => {
    expect(cwn.skills.filter((s) => s.magic).map((s) => s.id)).toEqual(['cast', 'summon']);
    expect(cwn.edges.find((e) => e.id === 'on-target')?.text).toMatch(
      /equal to your character level/,
    );
    expect(cwn.edges.filter((e) => e.magic).map((e) => e.id)).toEqual([
      'graced',
      'spellcaster',
      'summoner',
    ]);
    const ace = cwn.foci.find((f) => f.id === 'ace-driver');
    expect(ace?.level1).toMatch(/^Gain Drive as a bonus skill/);
    expect(ace?.level2).toMatch(/^Gain Fix as a bonus skill/);
    expect(cwn.foci.find((f) => f.id === 'all-natural')?.level2).toBeNull();
    expect(cwn.foci.find((f) => f.id === 'henchkeeper')?.description).toMatch(/lost souls/);
  });

  it('matches hand-checked backgrounds, budgets, and bonus skills (1.3.3, 1.5.2, 1.6.1, 1.6.2)', () => {
    const bum = cwn.backgrounds.find((b) => b.id === 'bum');
    expect(bum?.freeSkill).toEqual({ kind: 'skill', skill: 'survive' });
    expect(bum?.growth[0]).toEqual({ kind: 'attribute', amount: 1, pool: 'any' });
    expect(bum?.growth[1]).toEqual({ kind: 'attribute', amount: 2, pool: 'physical' });
    expect(bum?.learning[0]).toEqual({ kind: 'any-combat' });
    expect(bum?.learning[7]).toEqual({ kind: 'skill', skill: 'trade' });
    expect(cwn.backgrounds.find((b) => b.id === 'soldier')?.freeSkill).toEqual({
      kind: 'any-combat',
    });
    expect(cwn['gear-budgets'][9]).toEqual({
      id: 'level-10',
      level: 10,
      vehicle: 200000,
      drone: 80000,
    });
    const f = (id: string) => cwn.foci.find((x) => x.id === id)?.bonusSkills;
    expect(f('cyberdoc')).toEqual([
      { kind: 'skill', skill: 'fix' },
      { kind: 'skill', skill: 'heal' },
    ]);
    expect(f('shocking-assault')).toEqual([{ kind: 'choice', skills: ['punch', 'stab'] }]);
    expect(f('specialist')).toEqual([{ kind: 'non-combat' }]);
    expect(f('unregistered')).toEqual([]);
    const e = (id: string) => cwn.edges.find((x) => x.id === id);
    expect(e('educated')?.bonusSkills).toEqual([{ kind: 'any-skill' }]);
    expect(e('killing-blow')?.bonusSkills).toEqual([{ kind: 'any-combat' }]);
    expect(e('focused')?.repeatable).toBe(true);
    expect(e('voice-of-the-people')?.grantsFocus).toEqual({ id: 'pop-idol', level: 2 });
  });

  it('matches hand-checked mission gear (3.1.0)', () => {
    const g = (id: string) => cwn.gear.find((x) => x.id === id);
    expect(g('kit-medkit')).toMatchObject({ cost: 100, encumbrance: 1, freeWhenWorn: false });
    expect(g('kit-medkit')?.description).toMatch(/^These bundles of gear/);
    expect(g('wearable-light')).toMatchObject({ freeWhenWorn: true, encumbrance: 1 });
    expect(g('smartphone-basic')).toMatchObject({ encumbrance: null });
    expect(g('clothing-haute-couture')?.cost).toBe(10000);
  });

  it('matches hand-checked cyber (3.6.1, 3.6.7, 3.6.8.3)', () => {
    const c = (id: string) => cwn.cyberware.find((x) => x.id === id);
    expect(c('full-body-conversion')).toMatchObject({ cost: 6000000, type: 'body', strain: 0 });
    expect(c('cyberears')).toMatchObject({
      name: 'Cyberears (pair)',
      strain: 0.25,
      concealment: 'touch',
    });
    expect(c('medusa-implant')).toMatchObject({ concealment: 'sight', strain: 0.5 });
    expect(c('skillplug-jack-i')).toMatchObject({ type: 'head', source: { section: '3.6.7.7' } });
    expect(c('prosthetic-cyber-i')).toMatchObject({ type: 'none' });
    expect(c('dermal-armor-i')?.description).toMatch(/base ranged and melee AC of 16/);
    expect(cwn['install-tiers'][4]).toMatchObject({
      minStrain: 3.1,
      maxStrain: null,
      cost: 50000,
      difficulty: 12,
    });
    expect(cwn['install-tiers'][2]).toMatchObject({ recovery: { amount: 4, unit: 'day' } });
    expect(cwn.complications[6]).toMatchObject({ id: 'debilitating', roll: 7 });
    expect(cwn['chrome-syndromes'].find((s) => s.id === 'murderous')).toMatchObject({
      summary: 'unable to stop killing',
      maxBonus: 6,
      effect: expect.stringMatching(/^Must personally kill/),
    });
  });

  it('matches hand-checked drones and fittings (3.8.1, 3.8.3)', () => {
    expect(cwn.drones.find((d) => d.id === 'kerberos')).toMatchObject({
      cost: 15000,
      ac: 18,
      traumaTarget: 8,
      hp: 25,
      fittings: 6,
      move: { meters: 20, mode: 'ground' },
      hardpoints: 3,
      encumbrance: null,
    });
    expect(cwn.drones.find((d) => d.id === 'hummingbird')?.move).toEqual({
      meters: 10,
      mode: 'fly',
    });
    expect(cwn['drone-fittings'].find((f) => f.id === 'command-deck-kill')).toMatchObject({
      name: 'Command Deck/Kill',
      costPercent: 25,
      text: expect.stringMatching(/^The drone has autonomous attack routines/),
    });
  });

  it('matches hand-checked vehicles, fittings, and vehicle guns (3.9.0 to 3.9.3.1)', () => {
    const v = (id: string) => cwn.vehicles.find((x) => x.id === id);
    expect(v('truck')).toMatchObject({ cost: 7500, size: 'large', mass: 14, hp: 35, armor: 6 });
    expect(v('tank')).toMatchObject({ cost: 500000, restricted: true, armor: 0, immunity: 'tank' });
    expect(v('apc')).toMatchObject({ speed: -1, immunity: 'heavy-only', crew: 16 });
    expect(v('micro-flyer')?.description).toMatch(/^One of a class of featherlight aircraft/);
    expect(v('dropcraft')?.cost).toBe(1000000);
    const f = (id: string) => cwn['vehicle-fittings'].find((x) => x.id === id);
    expect(f('cargo-space')).toMatchObject({ cost: 0, mass: 1 });
    expect(f('power-system-large')).toMatchObject({ power: -8, mass: 5, minSize: 'large' });
    expect(f('power-system-small')?.text).toMatch(/^These fittings add extra Power/);
    expect(f('limpet-mount-medium')).toMatchObject({ cost: 10000, mass: 6 });
    const w = (id: string) => cwn.weapons.find((x) => x.id === id);
    expect(w('mounted-autogun')).toMatchObject({
      category: 'vehicle',
      suppress: true,
      vsMachines: true,
      encumbrance: null,
      trauma: { rating: 2 },
    });
    expect(w('shrieker-gun')).toMatchObject({
      nonLethal: true,
      magazine: null,
      attributes: [],
      trauma: null,
    });
  });

  it('has authored wastes whose maps, foes, and machines check out', () => {
    expect(WastesContentSchema.parse(SHIPPED_WASTES)).toStrictEqual(SHIPPED_WASTES);
    const w = loadWastes();
    const dangers = WastesContentSchema.shape.threat.shape.dangers;
    const easy = { word: 'easy', minWinRate: 0.9, downBelow: 0.25 };
    expect(dangers.safeParse([easy, { word: 'any', minWinRate: 0 }]).success).toBe(true);
    expect(dangers.safeParse([easy]).success).toBe(false);
    expect(dangers.safeParse([{ ...easy, minWinRate: 0 }]).success).toBe(false);
    expect(dangers.safeParse([]).success).toBe(false);
    // Creatures may use Sam's house magic (8g), folded into the SRD's.
    expect(wastesProblems(withHouseMagic(cwn, loadMagicRules()), w)).toEqual([]);
    expect(w.maps.map((m) => m.id)).toEqual([
      'city-edge',
      'dead-suburbs',
      'deep-wastes',
      'blight-edge',
      'hollow-reach',
      'dragon-wastes',
    ]);
    expect(w.magicStart).toEqual({ map: 'blight-edge', col: 3, row: 12 });
    expect(w.creatures).toHaveLength(29);
    const [map] = w.maps;
    if (!map) throw new Error('no maps');
    const broken = {
      ...w,
      maps: [
        {
          ...map,
          terrain: ['pp', 'p?p'],
          overlay: ['=x', '...', '...'],
          sites: [{ ...nth(map.sites, 0), col: 9, row: 9 }],
          exits: [{ name: 'nowhere', col: 1, row: 1, to: { map: 'gone', col: 0, row: 0 } }],
          encounters: [
            {
              ...nth(map.encounters, 0),
              id: 'nope',
              ride: { model: 'zip', fittings: [], weapons: ['ray'], crew: 1 },
            },
            {
              ...nth(map.encounters, 0),
              kind: 'machine' as const,
              id: 'nada',
              ride: { model: 'car', fittings: [], weapons: [], crew: 1 },
            },
          ],
        },
      ],
      machines: [{ id: 'm', name: 'M', drone: 'zep', fittings: ['fin'], weapons: ['ray'] }],
      start: { map: 'gone', col: 0, row: 0 },
      captives: [],
      groups: { ...w.groups, names: {} },
    };
    expect(wastesProblems(withHouseMagic(cwn, loadMagicRules()), broken)).toEqual([
      "city-edge: overlay row 0 doesn't match",
      'city-edge: terrain row 1 is 3 wide, not 2',
      'city-edge: unknown terrain ? in row 1',
      "city-edge: overlay row 1 doesn't match",
      'city-edge: overlay and terrain differ in height',
      'city-edge: Gate Nine is off the map or on impassable land',
      'city-edge: nowhere is off the map or on impassable land',
      'city-edge: nowhere leads nowhere',
      'city-edge: unknown npc nope',
      'city-edge: unknown vehicle zip',
      'city-edge: unknown weapon ray',
      'city-edge: unknown machine nada',
      'city-edge: only people ride (nada)',
      'machines/m: unknown drone zep',
      'machines/m: unknown weapon ray',
      'machines/m: unknown fitting fin',
      'start: not on passable land',
      'magicStart: not on passable land',
    ]);
  });

  it('has authored vehicle rules that name real fittings, guns, and vehicles', () => {
    expect(VehicleRulesSchema.parse(SHIPPED_VEHICLE_RULES)).toStrictEqual(SHIPPED_VEHICLE_RULES);
    const rules = loadVehicleRules();
    expect(vehicleRulesProblems(cwn, rules)).toEqual([]);
    const broken = {
      ...rules,
      fittings: [{ id: 'nope' }, { id: 'medbay' }, { id: 'medbay' }],
      houseFittings: [{ ...nth(rules.houseFittings, 0), id: 'medbay' }],
      houseMods: [{ ...nth(rules.houseMods, 0), id: 'q-cladding' }],
      mods: [{ id: 'nope', requires: 'nada' }],
      mounts: { ...rules.mounts, only: [{ weapon: 'nada', vehicles: ['zip'] }] },
      rig: {
        name: 'R',
        model: 'bus',
        fittings: ['sofa'],
        weapons: ['knife', 'spoon'],
        mods: ['tanks'],
      },
      rigBudget: { dollars: 1, models: ['zep'] },
      refit: {
        ...rules.refit,
        fittings: ['sofa', 'crash-pod', 'power-system-small', 'power-system-small'],
        guns: ['spoon', 'knife', 'automatic-rifle'],
        crewGuns: ['grnd-launcher', 'combat-rifle'],
      },
    };
    expect(vehicleRulesProblems(cwn, broken)).toEqual([
      'fittings: unknown fitting nope',
      'fittings: medbay is listed twice',
      'houseFittings: medbay is already in the SRD',
      'houseMods: q-cladding is already in the SRD',
      'mods: unknown mod nope',
      'mods: unknown mod nada',
      'mounts: unknown weapon nada',
      'mounts: unknown vehicle zip',
      'rig: unknown vehicle bus',
      'rig: unknown fitting sofa',
      'rig: unknown weapon spoon',
      'rig: unknown mod tanks',
      'rigBudget: unknown vehicle zep',
      "rigBudget: the stock rig's bus isn't a model",
      'refit: power-system-small is listed twice',
      'refit: unknown fitting sofa',
      'refit: crash-pod does nothing',
      'refit: unknown gun spoon',
      "refit: knife can't be mounted",
      "refit: automatic-rifle isn't sold openly",
      "refit: grnd-launcher can't be mounted",
    ]);
  });

  it('has authored drone rules that name real fittings', () => {
    expect(DroneRulesSchema.parse(SHIPPED_DRONE_RULES)).toStrictEqual(SHIPPED_DRONE_RULES);
    expect(droneRulesProblems(cwn, loadDroneRules())).toEqual([]);
    expect(
      droneRulesProblems(cwn, {
        fittings: [{ id: 'nope' }, { id: 'sleep-mode' }, { id: 'sleep-mode' }],
      }),
    ).toEqual(['fittings: unknown fitting nope', 'fittings: sleep-mode is listed twice']);
  });

  it('has authored cyber rules that name real systems', () => {
    expect(CyberRulesSchema.parse(SHIPPED_CYBER_RULES)).toStrictEqual(SHIPPED_CYBER_RULES);
    expect(cyberRulesProblems(cwn, loadCyberRules())).toEqual([]);
    const broken = {
      systems: [
        { id: 'fleshmod', halvedBy: ['nope'] },
        { id: 'fleshmod', requires: { anyOf: ['nada'] } },
      ],
      listedElsewhere: [
        { under: 'skin' as const, system: 'ghost-chrome' },
        { under: 'body' as const, system: 'dermal-armor-trauma-shielding' },
        { under: 'skin' as const, system: 'dermal-armor-trauma-shielding' },
      ],
      syndromes: [{ id: 'grumpy' }],
    };
    expect(cwn.cyberware.find((c) => c.id === 'dermal-armor-trauma-shielding')?.type).toBe('body');
    expect(cyberRulesProblems(cwn, broken)).toEqual([
      'systems/fleshmod: unknown cyber nope',
      'systems: fleshmod is listed twice',
      'systems/fleshmod: unknown cyber nada',
      'listedElsewhere: unknown cyber ghost-chrome',
      'listedElsewhere/dermal-armor-trauma-shielding: already listed under body',
      'syndromes: unknown syndrome grumpy',
    ]);
  });

  it('matches hand-checked armor (3.3.0)', () => {
    expect(cwn.armor.find((a) => a.id === 'heavy-armored-suit')).toMatchObject({
      kind: 'suit',
      rangedAc: 20,
      meleeAc: 18,
      soak: 15,
      encumbrance: 3,
      traumaTargetModifier: 3,
      cost: 20000,
      restricted: true,
      heavy: true,
    });
    expect(cwn.armor.find((a) => a.id === 'absorption-plates')).toMatchObject({
      kind: 'accessory',
      soak: 3,
      heavy: true,
      notOnSuits: true,
    });
    expect(cwn.armor.some((a) => a.name === 'Obsolete Tech')).toBe(false);
  });

  it('matches hand-checked weapons (3.4.2 to 3.4.4)', () => {
    const w = (id: string) => cwn.weapons.find((x) => x.id === id);
    expect(w('rifle')).toMatchObject({
      damage: d(1, 10, 2),
      range: { normal: 200, max: 400 },
      cost: 1000,
      magazine: 6,
      trauma: { die: d(1, 8), rating: 3 },
    });
    expect(w('combat-rifle')).toMatchObject({ burst: true, restricted: true, cost: 2500 });
    expect(w('advanced-bow')).toMatchObject({ quickReload: true, trauma: { die: d(1, 8, 1) } });
    expect(w('sniper-rifle')).toMatchObject({ restRequired: true, range: { normal: 1000 } });
    expect(w('taser-pistol')).toMatchObject({ trauma: null });
    expect(w('big-club')).toMatchObject({
      nonLethal: true,
      twoHanded: true,
      shock: { damage: 2, maxAc: 18 },
    });
    expect(w('club')).toMatchObject({ cost: null, attributes: ['str'] });
    expect(w('unarmed-attack')).toMatchObject({ range: null, encumbrance: null, shock: null });
    expect(w('grenade-flash')).toMatchObject({ damage: null, range: { normal: 10, max: 30 } });
    expect(w('hvy-machine-gun')).toMatchObject({
      suppress: true,
      vsMachines: true,
      range: { normal: 500, max: 2000 },
      cost: 10000,
    });
    expect(w('demo-charge')).toMatchObject({ attributes: [], magazine: null });
  });

  it('matches hand-checked stat blocks (5.3.0 to 5.6.0)', () => {
    const n = (id: string) => cwn.npcs.find((x) => x.id === id);
    expect(n('cybered-attack-beast')).toMatchObject({
      group: 'animals',
      hitDice: 5,
      hp: 25,
      rangedAttack: null,
      meleeAttack: 8,
      attacks: 2,
      damage: d(1, 8, 4),
      traumaTarget: 7,
      shock: { damage: 4, maxAc: null },
      armor: null,
    });
    expect(n('low-end-private-security-and-street-muscle')).toMatchObject({
      soak: 2,
      rangedAttack: 1,
      shock: { damage: 1, maxAc: 18 },
      shockNonLethal: true,
      armor: 'Reinforced Clothing',
    });
    expect(n('response-team-commander-or-swat-captain')?.weapons[0]).toEqual({
      name: 'Combat Rifle',
      damage: d(1, 12, 1),
      trauma: { die: d(1, 8), rating: 3 },
      shock: null,
      magazine: 30,
      burst: true,
      nonLethal: false,
    });
    expect(n('gang-member')?.traits[0]).toEqual({
      name: 'One of the following cybersystems',
      text: '',
    });
    expect(n('megacorp-ceos-personal-guard')?.weapons.map((x) => x.name)).toEqual([
      'Modded Light Pistol',
      '3 flash grenades/3 frag',
    ]);
  });
});

describe('the CWN extractor', () => {
  it('reads a section through its subsections', () => {
    const t = new CwnText('1.1.0 A\r\nx\r\n1.1.1 B\r\ny\r\n1.2.0 C\r\nz');
    expect(t.section('1.1.0')).toEqual(['x', '1.1.1 B', 'y']);
    expect(t.section('1.2.0')).toEqual(['z']);
    expect(() => t.section('9.9.9')).toThrow(/no section/);
  });

  it('reads named lines and skips the rest', () => {
    expect(namedLines(['Alpha: one', 'no colon here', ' Beta Two: two '])).toEqual([
      { name: 'Alpha', text: 'one' },
      { name: 'Beta Two', text: 'two' },
    ]);
  });

  it('parses table cells and rejects malformed ones', () => {
    expect(parseAmount('10K')).toBe(10000);
    expect(parseAmount('6M')).toBe(6000000);
    expect(parseAmount('7.5K')).toBe(7500);
    expect(() => parseAmount('ten')).toThrow(/amount/);
    expect(parseRange('-')).toBeNull();
    expect(() => parseRange('10')).toThrow(/range/);
    expect(parseDollars('N/A')).toEqual({ cost: null, restricted: false });
    expect(parseDollars('$5,000@')).toEqual({ cost: 5000, restricted: true });
    expect(() => parseDollars('500')).toThrow(/dollar/);
    expect(parseTrauma('-', '-')).toBeNull();
    expect(() => parseTrauma('1d6', '3')).toThrow(/trauma/);
    expect(parseShock('None')).toBeNull();
    expect(parseShock('8/Any')).toEqual({ damage: 8, maxAc: null });
    expect(() => parseShock('lots')).toThrow(/Shock/);
  });

  it('parses NPC weapon notes and rejects unknown ones', () => {
    expect(parseNpcWeapon('Club', '1d4, Shock 1/18, non-lethal')).toMatchObject({
      shock: { damage: 1, maxAc: 18 },
      nonLethal: true,
    });
    expect(() => parseNpcWeapon('X', 'lots')).toThrow(/not an NPC weapon/);
    expect(() => parseNpcWeapon('X', '1d4, sparkly')).toThrow(/unknown NPC weapon note/);
  });

  it('parses bonus skills and background entries', () => {
    expect(parseBonusSkills('Gain any skill as a bonus skill.')).toEqual([{ kind: 'any-skill' }]);
    expect(parseBonusSkills('No skills here.')).toEqual([]);
    expect(parseBackgroundEntry('+2 Mental')).toEqual({
      kind: 'attribute',
      amount: 2,
      pool: 'mental',
    });
    expect(parseBackgroundEntry('Any Skill')).toEqual({ kind: 'any-skill' });
  });

  it('reports unknown skill and focus references', () => {
    const [edge] = cwn.edges;
    const [bg] = cwn.backgrounds;
    if (!edge || !bg) throw new Error('missing data');
    const broken = {
      ...cwn,
      edges: [
        {
          ...edge,
          bonusSkills: [{ kind: 'choice' as const, skills: ['nope', 'fix'] }],
          grantsFocus: { id: 'nope', level: 2 },
        },
      ],
      backgrounds: [{ ...bg, freeSkill: { kind: 'skill' as const, skill: 'nope' } }],
    };
    expect(cwnCrossReferenceErrors(broken)).toEqual([
      `edges/${edge.id}: unknown skill nope`,
      `edges/${edge.id}: unknown focus nope`,
      `backgrounds/${bg.id}: unknown skill nope`,
    ]);
    expect(cwnCrossReferenceErrors(cwn)).toEqual([]);
  });

  it('reports duplicate ids', () => {
    expect(duplicateIdErrors({ a: [{ id: 'x' }, { id: 'x' }] })).toEqual(['a: duplicate id "x"']);
  });
});
