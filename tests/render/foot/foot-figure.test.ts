import { describe, expect, it } from 'vitest';
import { loadChromeFigures, loadCrawl } from '../../../src/data/cwn.ts';
import type { Combatant } from '../../../src/game/cwn/combat/types.ts';
import {
  buildsOf,
  figureFor,
  operatorFigure,
  shownWeapon,
  type FootFigure,
} from '../../../src/render/foot/foot-figure.ts';
import { shapeOf } from '../../../src/render/foot/foot-art.ts';
import { bakeFigure, bakePiece } from '../../../src/render/foot/foot-sprite.ts';
import { emptyMask } from '../../../src/render/pixel/mask.ts';
import type { OperatorLook } from '../../../src/render/pixel/operator.ts';
import { MAT, SHADES } from '../../../src/render/pixel/palette.ts';
import type { Rasterize } from '../../../src/render/pixel/sprites.ts';
import { cwn } from '../../game/cwn/fixture.ts';
import { ctx } from '../../game/cwn/wastes/helpers.ts';
import { fighter, foe, knife, nth, weapon } from '../../game/cwn/combat/helpers.ts';

const figures = loadChromeFigures();
const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id).sort();
const LOOK: OperatorLook = {
  ...{ id: 'mara', jacket: 'cloth', health: 'fine', down: false },
  ...{ heavy: false, deck: false, eyes: false, temple: false, shoulder: false, collar: false },
};
const from = (kind: NonNullable<Combatant['look']>['from'], id: string) =>
  foe(id, { look: { from: kind, id } });

describe('the figures’ content (data/content/chrome/figures.json)', () => {
  it('draws every foe there is, and nothing that isn’t one', () => {
    const groups = new Set(cwn.npcs.map((n) => n.group));
    expect(Object.keys(figures.npcGroups).sort()).toEqual([...groups].sort());
    expect(ids(cwn.npcs)).toEqual(expect.arrayContaining(Object.keys(figures.npcs)));
    expect(Object.keys(figures.creatures).sort()).toEqual(ids(ctx.content.creatures));
    expect(Object.keys(figures.machines).sort()).toEqual(ids(ctx.content.machines));
    expect(Object.keys(figures.sentries).sort()).toEqual(ids(loadCrawl().sentries));
  });

  it('draws every weapon there is', () => {
    expect(ids(cwn.weapons)).toEqual(Object.keys(figures.weapons).sort());
  });
});

describe('who is drawn as what', () => {
  const builds = (c: Combatant, group?: string) => buildsOf(figures, c, group);

  it('goes by what they were built from', () => {
    expect(builds(from('creature', 'troll'))).toBe(figures.creatures.troll);
    expect(builds(from('machine', 'feral-roach'))).toBe(figures.machines['feral-roach']);
    expect(builds(from('sentry', 'ai-core'))).toBe(figures.sentries['ai-core']);
    expect(builds(from('npc', 'major-gang-boss'), 'gangers')).toBe(figures.npcs['major-gang-boss']);
    expect(builds(from('npc', 'gang-member'), 'gangers')).toBe(figures.npcGroups.gangers);
    expect(builds(from('npc', 'unheard-of'))).toBeUndefined();
    expect(builds(foe('x'))).toBeUndefined();
  });

  it('draws drones by how they move, and spirits as spirits', () => {
    const drone = (mode: string | null) =>
      builds(
        fighter('d', {
          kind: 'drone',
          droneMove: mode === null ? null : ({ mode, meters: 10 } as never),
        }),
      );
    expect(drone('fly')).toBe(figures.drones.fly);
    expect(drone('swim')).toBe(figures.drones.swim);
    expect(drone('ground')).toBe(figures.drones.ground);
    expect(drone(null)).toBe(figures.drones.ground);
    expect(builds(fighter('m', { kind: 'machine' }))).toBe(figures.drones.ground);
    expect(builds(fighter('s', { kind: 'spirit' }))).toBe(figures.spirits);
  });

  it('gives a gang’s members a build each, and a stranger a plain one', () => {
    const member = (n: number) =>
      figureFor(figures, { ...from('npc', 'gang-member'), name: `Gang Member ${n}` }, 'gangers');
    expect(member(1).body).not.toEqual(member(3).body);
    expect(member(1).body).toEqual(member(1 + (figures.npcGroups.gangers ?? []).length).body);
    expect(figureFor(figures, foe('x'), undefined).upright).toBe(true);
  });

  it('draws every build there is', () => {
    const { creatures, npcs, npcGroups } = figures;
    for (const builds of Object.values({ ...creatures, ...npcs, ...npcGroups }))
      builds.forEach((_, i) => {
        const own = { ...figures, spirits: builds };
        const c = fighter('s', { kind: 'spirit', name: `S ${i + 1}`, weapons: [] });
        const { parts, size } = figureFor(own, c, undefined);
        expect(parts.length).toBeGreaterThan(1);
        expect(size).toBeGreaterThan(0.9);
      });
  });

  it('stands a leader taller, in shoulder plates', () => {
    const chief = from('creature', 'orc-warboss');
    const plain = figureFor(figures, chief, undefined);
    const boss = figureFor(figures, { ...chief, boss: true }, undefined);
    expect(boss.size).toBeGreaterThan(plain.size);
    expect(boss.parts).toHaveLength(plain.parts.length + 1);
    const troll = from('creature', 'troll');
    expect(figureFor(figures, { ...troll, boss: true }, undefined).size).toBeGreaterThan(
      figureFor(figures, troll, undefined).size,
    );
  });

  it('stands one who leads a group as tall as a boss', () => {
    const captain = from('npc', 'response-team-commander-or-swat-captain');
    const role = (leads: boolean) => ({ role: { fights: 'shooter' as const, leads } });
    const draw = (patch: Partial<Combatant>) =>
      figureFor(figures, { ...captain, ...patch }, 'corporate-security');
    expect(draw(role(true))).toEqual(draw({ boss: true }));
    expect(draw(role(false))).toEqual(draw({}));
  });

  it('leaves room over a mohawk for all of it, standing or in cover', () => {
    const builds = figures.npcGroups.gangers ?? [];
    const heads = builds.map((b) => (b.shape === 'person' ? b.head : ''));
    const member = (n: number, patch: Partial<Combatant> = {}) =>
      figureFor(
        figures,
        { ...from('npc', 'gang-member'), name: `Gang Member ${n + 1}`, ...patch },
        'gangers',
      );
    const tall = heads.indexOf('mohawk');
    const plain = heads.findIndex((h) => h !== 'mohawk');
    expect([tall >= 0, plain >= 0]).toEqual([true, true]);
    for (const patch of [{}, { cover: true }]) {
      expect(member(tall, patch).top).toBe(member(plain, patch).top - 4);
    }
  });

  it('shows a blade in melee, and a gun at range', () => {
    const c = foe('x', { weapons: [weapon(), knife()] });
    expect(shownWeapon(c)?.id).toBe('heavy-pistol');
    expect(shownWeapon({ ...c, band: 'melee' })?.id).toBe('knife');
    expect(shownWeapon({ ...c, band: 'melee', weapons: [weapon()] })?.id).toBe('heavy-pistol');
    expect(shownWeapon({ ...c, weapons: [] })).toBeUndefined();
  });
});

describe('how they stand', () => {
  const pose = (patch: Partial<Combatant>) =>
    figureFor(figures, { ...from('npc', 'gang-member'), ...patch }, 'gangers');

  it('crouches in cover, but not in melee, and lies down when out of it', () => {
    expect(pose({}).pose).toBe('standing');
    const low = pose({ cover: true });
    expect(low.pose).toBe('cover');
    expect(low.top).toBeGreaterThan(pose({}).top);
    expect(pose({ cover: true, band: 'melee' }).pose).toBe('standing');
    expect(pose({ status: 'dead', cover: true }).pose).toBe('fallen');
  });

  it('keeps a machine as it is in cover', () => {
    expect(
      figureFor(figures, { ...from('machine', 'feral-roach'), cover: true }, undefined).pose,
    ).toBe('standing');
  });

  it('drops the weapon with its owner, and has none drawn for a stat block’s own', () => {
    const parts = (patch: Partial<Combatant>) => pose(patch).parts.length;
    expect(parts({ status: 'dead' })).toBeLessThan(parts({}));
    expect(parts({ weapons: [weapon({ id: 'body-blades' })] })).toBe(parts({ status: 'dead' }));
  });
});

describe('an operator', () => {
  const draw = (look: Partial<OperatorLook>, patch: Partial<Combatant> = {}) =>
    operatorFigure(figures, fighter('mara', patch), { ...LOOK, ...look }, weapon());

  it('wears their portrait’s own colours, as whole ramps', () => {
    const { ramps } = draw({});
    expect(Object.keys(ramps)).toHaveLength(3);
    for (const ramp of Object.values(ramps)) expect(ramp).toHaveLength(SHADES);
    expect(draw({ id: 'someone-else' }).ramps).not.toEqual(ramps);
  });

  it('shows their implants, deck, and armor over their jacket', () => {
    const plain = draw({}).parts.length;
    const marks = {
      heavy: true,
      shoulder: true,
      collar: true,
      deck: true,
      temple: true,
      eyes: true,
    };
    expect(draw(marks).parts.length).toBe(plain + 7);
    expect(draw({ jacket: 'plates' }).parts).not.toEqual(draw({ jacket: 'leathers' }).parts);
    expect(draw({}, { status: 'mortal' }).parts.length).toBeLessThan(plain);
    expect(draw({ jacket: 'plates' }, { cover: true }).pose).toBe('cover');
  });
});

/** Stands in for the browser: each shape covers the middle of its box. */
const raster: Rasterize = (s) => {
  const m = emptyMask(s.box.x, s.box.y, s.box.w, s.box.h);
  for (let y = 10; y < 40; y++) for (let x = 14; x < 30; x++) m.on[y * m.w + x] = 1;
  return m;
};

describe('a figure in whole pixels', () => {
  const figure: FootFigure = figureFor(figures, from('creature', 'troll'), undefined);
  const bake = (f: FootFigure, more: object = {}) =>
    bakeFigure(f, 48, { flip: false, struck: false, place: 'street', ...more }, raster);
  const at = (b: ReturnType<typeof bake>, x: number, y: number) => [
    ...b.rgba.slice((y * b.width + x) * 4, (y * b.width + x) * 4 + 4),
  ];

  it('is drawn on nothing, standing on its feet', () => {
    const b = bake(figure);
    expect(at(b, 0, 0)).toEqual([0, 0, 0, 0]);
    expect(at(b, 20, 20)[3]).toBe(255);
    expect(b.foot.x).toBeGreaterThan(0);
    expect(b.foot.y).toBeLessThan(b.height);
  });

  it('faces the other way, lies down, and lights up when struck', () => {
    const flipped = bake(figure, { flip: true });
    expect(flipped.foot.x).toBe(flipped.width - bake(figure).foot.x);
    expect(at(bake(figure, { struck: true }), 20, 20)).not.toEqual(at(bake(figure), 20, 20));
    expect(bake({ ...figure, pose: 'fallen' }).width).toBe(bake(figure).width);
    expect(bake({ ...figure, pose: 'fallen', upright: false }).width).toBe(bake(figure).width);
  });

  it('draws a piece of cover the same way, turned toward the other side for the foes', () => {
    const piece = (flip: boolean) => bakePiece('car', 48, { flip, place: 'wastes' }, raster);
    const [ours, theirs] = [piece(false), piece(true)];
    expect(at(ours, 0, 0)[3]).toBe(0);
    expect(at(ours, 20, 20)[3]).toBe(255);
    expect(ours.foot.y).toBeLessThan(ours.height);
    expect(ours.foot.x + theirs.foot.x).toBe(ours.width);
  });

  it('uses an operator’s own colours over the palette’s', () => {
    const red = Array.from({ length: SHADES }, (): [number, number, number] => [200, 0, 0]);
    const own = { ...figure, parts: [nth(figure.parts, 0)], body: [MAT.cloth, 0.9] as const };
    expect(at(bake({ ...own, ramps: { [MAT.cloth]: red } }), 20, 20)).toEqual([200, 0, 0, 255]);
  });

  it('has a body, lights, and a top for every shape', () => {
    const shapes = [
      ...['zombie', 'hound', 'brute-beast', 'troll', 'drake', 'crawler', 'flyer', 'submersible'],
      ...['robot', 'turret', 'core', 'spirit'],
    ] as Parameters<typeof shapeOf>[0][];
    for (const shape of shapes) {
      const { body, lights, top } = shapeOf(shape);
      expect(body.length, shape).toBeGreaterThan(0);
      expect(lights.length, shape).toBeGreaterThan(0);
      expect(top, shape).toBeLessThan(30);
      for (const p of [...body, ...lights]) expect(p.d, shape).not.toMatch(/NaN|undefined/);
    }
  });
});
