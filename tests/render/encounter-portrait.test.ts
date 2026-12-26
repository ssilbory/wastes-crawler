import { describe, expect, it } from 'vitest';
import { lightPortrait } from '../../src/render/encounter-light.ts';
import {
  crawlPortrait,
  encounterPortrait,
  ROW_SHOWN,
} from '../../src/render/encounter-portrait.ts';
import { walkLight } from '../../src/render/dungeon-light.ts';
import { data } from '../game/combat/helpers.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';

function fight(kind: 'npc' | 'creature' | 'machine', id: string, count = 1) {
  return {
    foes: { kind, id, count: 1, weight: 1, bullets: null, scrap: null, fuel: null },
    sentry: null,
    rung: null,
    key: null,
    count,
  };
}

describe('first-person encounter art', () => {
  it('uses the portrait for each setting or base monster, preserving gaps in mixed groups', () => {
    const foes = encounterPortrait(data, [['barrow-rat', 'thug-or-militia'], ['gnawing-dead']]);
    expect(foes.map((f) => f.portrait)).toEqual(['gnawing-dead', undefined, 'barrow-rat']);
    expect(encounterPortrait(data, [['clockwork-servitor']])[0]?.motion).toBe('still');
    expect(foes[0]?.motion).toBe('breathe');
    expect(foes[1]?.figure).toEqual(expect.objectContaining({ kind: 'monster' }));
  });

  it('offsets single-file groups so each row is visible', () => {
    const line = encounterPortrait(data, Array<string[]>(3).fill(['gnawing-dead']));
    expect(line.map((f) => f.x + f.size / 2)).toEqual([228, 92, 160]);
  });

  it('uses the resolved count, keeping the crowd inside the view and capping each row', () => {
    const group = crawlPortrait(ctx, fight('creature', 'rage-zombie', 7));
    expect(group.map((f) => f.depth)).toEqual([3, 3, 2, 2, 2, 2, 2]);
    for (const f of group) {
      expect(f.portrait).toBe('rage-zombie');
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x + f.size).toBeLessThanOrEqual(320);
    }
    expect(crawlPortrait(ctx, fight('npc', 'unknown', 100)).length).toBe(3 * ROW_SHOWN);
  });

  it('distinguishes flying and grounded machines, living foes, and fallback figures', () => {
    expect(crawlPortrait(ctx, fight('machine', 'feral-javelin'))[0]).toMatchObject({
      motion: 'hover',
      portrait: 'feral-javelin',
    });
    expect(crawlPortrait(ctx, fight('machine', 'feral-roach'))[0]).toMatchObject({
      motion: 'still',
      portrait: 'feral-roach',
    });
    expect(crawlPortrait(ctx, fight('creature', 'troll'))[0]).toMatchObject({
      motion: 'breathe',
      portrait: 'troll',
    });
    expect(crawlPortrait(ctx, fight('creature', 'trioxin-corpse'))[0]).toMatchObject({
      figure: { shape: 'walking-dead' },
      portrait: undefined,
    });
    expect(crawlPortrait(ctx, fight('npc', 'unknown'))[0]?.figure).toMatchObject({
      shape: 'soldier',
    });
    expect(crawlPortrait(ctx, null)).toEqual([]);
    expect(
      crawlPortrait(ctx, { ...fight('machine', 'feral-roach'), foes: null, sentry: 'core' }),
    ).toEqual([]);
  });

  it.each([
    ['npc', 'vicious-guard-dog', 'hound'],
    ['npc', 'cybered-attack-beast', 'cyber-hound'],
    ['npc', 'gang-member', 'gunslinger'],
    ['creature', 'orc-warrior', 'orc-shotgun'],
    ['creature', 'vr-trooper', 'vr-armor'],
    ['creature', 'drake', 'drake'],
    ['creature', 'unknown', 'beast'],
    ['machine', 'unknown', 'automaton'],
  ] as const)('draws %s %s as %s', (kind, id, shape) => {
    expect(crawlPortrait(ctx, fight(kind, id))[0]?.figure).toMatchObject({ shape });
  });

  it('shows the boss ahead of guards and keeps the core’s escorts', () => {
    const boss = crawlPortrait(ctx, { ...fight('npc', 'gang-member', 2), rung: 'razor' });
    expect(boss.map((f) => f.depth)).toEqual([3, 3, 2]);
    const core = crawlPortrait(ctx, {
      ...fight('machine', 'kerberos-sentinel', 2),
      rung: 'warden',
      sentry: 'ai-core',
    });
    expect(core.map((f) => f.portrait)).toEqual([
      'kerberos-sentinel',
      'kerberos-sentinel',
      undefined,
    ]);
  });

  it('draws both armed and unarmed leaders in front of their guards', () => {
    const troll = fight('creature', 'troll', 2);
    const toll = crawlPortrait(ctx, {
      ...troll,
      rung: 'troll-brute',
      also: [{ foes: { ...troll.foes, id: 'rage-zombie' }, count: 3 }],
    });
    expect(toll.map((f) => [f.depth, f.portrait])).toEqual([
      [4, 'rage-zombie'],
      [4, 'rage-zombie'],
      [4, 'rage-zombie'],
      [3, 'troll'],
      [3, 'troll'],
      [2, undefined],
    ]);
    expect(toll.at(-1)?.figure).toEqual({ kind: 'monster', shape: 'troll-brute', large: true });
    const orcs = crawlPortrait(ctx, { ...troll, rung: 'orc-warboss' });
    expect(orcs.at(-1)?.figure).toMatchObject({ shape: 'orc-chief', large: true });
  });

  it('warms the sprite, leaves its transparent margin alone, and dims distant rows unless lit', () => {
    const original = encounterPortrait(data, [['barrow-rat']])[0];
    if (!original) throw new Error('missing rat');
    const draw = (depth: number, strength = 0) => {
      const pixels = new Uint8ClampedArray([
        100, 100, 100, 255, 100, 100, 100, 255, 0, 0, 0, 0, 0, 0, 0, 0,
      ]);
      const bottom = lightPortrait(pixels, { ...original, depth, size: 2, x: 159 }, walkLight(), [
        { depth: depth - 0.5, lateral: 0, strength },
      ]);
      expect(bottom).toBe(1);
      expect(pixels.slice(8)).toEqual(new Uint8ClampedArray(8));
      return pixels;
    };
    const near = draw(2);
    expect(near[0]).toBeGreaterThan(near[2] as number);
    expect(near[0]).toBeGreaterThan(draw(4)[0] as number);
    expect(draw(4, 1)[0]).toBeGreaterThan(draw(4)[0] as number);
  });
});
