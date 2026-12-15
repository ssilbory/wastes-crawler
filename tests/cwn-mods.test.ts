import { describe, expect, it } from 'vitest';
import { loadCwnSrd, loadModRules, SHIPPED_MOD_RULES } from '../src/data/cwn.ts';
import { modRulesProblems } from '../src/data/mods-check.ts';
import { ModRulesSchema, OperatorItemSchema } from '../src/data/schemas/cwn/index.ts';

const cwn = loadCwnSrd();
const rules = loadModRules();

describe('data/cwn-srd gear mods', () => {
  it('matches hand-checked weapon and armor mods (3.3.4, 3.4.5)', () => {
    expect(cwn['weapon-mods'].find((m) => m.id === 'predictive-guidance')).toMatchObject({
      fix: 3,
      cost: 15000,
      components: 2,
    });
    expect(cwn['weapon-mods'].find((m) => m.id === 'extended-mag')?.text).toMatch(/double/);
    expect(cwn['armor-mods'].find((m) => m.id === 'trauma-dampers')).toMatchObject({
      fix: 3,
      cost: 10000,
      components: 1,
    });
  });

  it('matches hand-checked drone and cyber mods (3.6.6, 3.8.2)', () => {
    expect(cwn['drone-mods'].find((m) => m.id === 'redundant-systems')).toMatchObject({
      fix: 2,
      drive: 2,
      costPercent: 50,
    });
    // The mod's own price, not the backup batteries'.
    expect(cwn['drone-mods'].find((m) => m.id === 'battery-swapping')?.costPercent).toBe(10);
    expect(cwn['cyberware-mods'].find((m) => m.id === 'tailored-interface')).toMatchObject({
      fix: 1,
      heal: 3,
      costPercent: 30,
      components: 1,
    });
  });
});

describe('data/content/chrome/mod-rules.json', () => {
  it('parses to itself and names real mods and cyber', () => {
    expect(ModRulesSchema.parse(SHIPPED_MOD_RULES)).toStrictEqual(SHIPPED_MOD_RULES);
    expect(modRulesProblems(cwn, rules)).toEqual([]);
  });

  it('leaves out mods with nothing in the game to act on', () => {
    const ids = (k: 'weapon' | 'armor' | 'drone' | 'cyber') => rules[k].map((r) => r.id);
    expect(ids('weapon')).not.toContain('concealed');
    expect(ids('armor')).not.toContain('tailored-rig');
    // The wastes can't add a fitting or gun to a drone, so mods making room for one do nothing.
    expect(ids('drone')).toEqual(['boosted-engine', 'heavy-plating', 'redundant-systems']);
    expect(ids('cyber')).not.toContain('profile-adjustment');
  });

  it('reports unknown, repeated, and unplayed mods, unknown cyber, and missing counts', () => {
    expect(
      modRulesProblems(cwn, {
        ...rules,
        droneComponents: [0],
        weapon: [
          { id: 'nope' },
          { id: 'customized' },
          { id: 'customized' },
          { id: 'autotargeting', needsCyber: ['ghost-jack'] },
        ],
        armor: [{ id: 'trauma-dampers', requires: 'absorption-pads' }],
        drone: [{ id: 'nope' }, { id: 'redundant-systems' }],
        cyber: [{ id: 'low-maintenance', systems: ['gunlink'], notOn: ['ghost-arm'] }],
      }),
    ).toEqual([
      'weapon: unknown mod nope',
      'weapon: customized is listed twice',
      'drone: unknown mod nope',
      'armor/trauma-dampers: needs absorption-pads, which is not played',
      'weapon/autotargeting: unknown cyber ghost-jack',
      'cyber/low-maintenance: unknown cyber ghost-arm',
      'droneComponents: no count for Fix-2',
    ]);
  });
});

describe('modded operator items', () => {
  const rifle = { kind: 'weapon' as const, id: 'rifle', quantity: 1 };
  const parse = (item: object) => OperatorItemSchema.safeParse(item).success;

  it('take a serial with mods, and a serial marks one unit', () => {
    expect(parse(rifle)).toBe(true);
    expect(parse({ ...rifle, quantity: 3, mods: [] })).toBe(true);
    expect(parse({ ...rifle, serial: 's1', mods: [{ id: 'customized' }] })).toBe(true);
    expect(parse({ ...rifle, serial: 's1' })).toBe(true);
    expect(parse({ ...rifle, mods: [{ id: 'customized' }] })).toBe(false);
    expect(parse({ ...rifle, quantity: 2, serial: 's1' })).toBe(false);
  });
});
