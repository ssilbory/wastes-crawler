import { describe, expect, it } from 'vitest';
import { HeldSchema, MonsterFigureSchema } from '../../src/data/schemas/index.ts';
import { createBattle } from '../../src/game/combat/battle.ts';
import { sideView } from '../../src/render/arena-view.ts';
import type { PersonView } from '../../src/render/figure-art.ts';
import { CENTAURS, type CentaurBeast } from '../../src/render/centaur-art.ts';
import { drawFigure } from '../../src/render/figure-draw.ts';
import { fighterParts } from '../../src/render/fighter-art.ts';
import { monsterParts } from '../../src/render/monster-art.ts';
import { portraitSprite } from '../../src/render/pixel/portrait.ts';
import { createRng } from '../../src/rules/rng.ts';
import { data, starter, who } from '../game/combat/helpers.ts';

const foot: PersonView = {
  kind: 'person',
  body: 'standard',
  head: 'plain',
  garb: 'armor',
  shield: false,
  held: 'axe',
};

describe('combat silhouettes', () => {
  it('draws the same paths in both modes and keeps dungeon figures unchanged', () => {
    for (const shape of MonsterFigureSchema.options) {
      const foe = { kind: 'monster', shape, large: true } as const;
      const smooth = drawFigure(foe, false, { fight: true });
      const pixels = portraitSprite(foe, false, 'far');
      expect(pixels.layers.map((l) => l.shape.d)).toEqual(smooth.parts.map((p) => p.d));
      expect(drawFigure(foe, false).parts).toEqual(monsterParts(shape));
    }
    expect(fighterParts({ ...foot, garb: 'cloak', held: 'bow' })).not.toEqual(fighterParts(foot));
    expect(fighterParts({ ...foot, shield: true }).length).toBeGreaterThan(
      fighterParts(foot).length,
    );
  });

  it('keeps weapon profiles distinct on foot and in the saddle', () => {
    for (const pose of [foot, { ...foot, mount: 'boar' } as const]) {
      const poses = HeldSchema.options.map((held) =>
        JSON.stringify(fighterParts({ ...pose, held })),
      );
      expect(new Set(poses).size).toBe(HeldSchema.options.length);
    }
    const rider = { ...foot, mount: 'boar', shield: true, head: 'ears' } as const;
    expect(drawFigure(rider, false, { fight: true }).transform).toBe('');
    expect(drawFigure(rider, true, { fight: true }).transform).toContain('rotate(90');
    expect(fighterParts(rider)).not.toEqual(fighterParts({ ...rider, mount: 'lizard' }));
    expect(portraitSprite(rider, false, 'near').layers.map((l) => l.shape.d)).toEqual(
      fighterParts(rider).map((p) => p.d),
    );
  });

  it('keeps a centaur’s beast half under every weapon, with a shield or without', () => {
    for (const [beast, { body }] of Object.entries(CENTAURS))
      for (const shield of [false, true]) {
        const half = { ...foot, body: 'centaur', beast: beast as CentaurBeast, shield } as const;
        const poses = HeldSchema.options.map((held) => {
          const paths = fighterParts({ ...half, held }).map((p) => p.d);
          expect(paths).toEqual(expect.arrayContaining(body.map((p) => p.d)));
          return paths.join();
        });
        expect(new Set(poses).size, beast).toBe(HeldSchema.options.length);
      }
  });

  it('uses the living mount in the rider portrait and keeps each fallen unit separate', () => {
    const battle = createBattle({
      data,
      rng: createRng('rider'),
      party: [{ character: starter('snag') }],
      mounts: [{ monster: 'war-boar', name: 'Bristle', rider: 0, hp: 8, maxHp: 12 }],
      npcs: [
        {
          monster: 'dire-wolf',
          name: 'Ash',
          row: 0,
          column: 1,
          hp: 4,
          maxHp: 6,
          noncombatant: false,
        },
      ],
      enemies: [['dire-wolf']],
    });
    const front = () => sideView(battle, 'party').rows[0];
    expect(front()?.[0]?.figure).toMatchObject({ kind: 'person', mount: 'boar' });
    expect(front()?.[0]?.mount).toMatchObject({ id: 'mount-0', hp: 8, figure: { shape: 'boar' } });
    expect(front()?.[0]?.mount?.ally).toBeUndefined();
    expect(front()?.[1]?.ally).toBe(true);
    expect(sideView(battle, 'enemy').rows[0]?.[0]?.ally).toBeUndefined();
    who(battle, 'pc-0').status = 'dying';
    expect(front()?.[0]?.figure).not.toHaveProperty('mount');
    who(battle, 'pc-0').status = 'active';
    who(battle, 'mount-0').status = 'dead';
    expect(front()?.[0]?.figure).not.toHaveProperty('mount');
    expect(front()?.[0]?.mount?.gone).toBe(true);
  });
});
