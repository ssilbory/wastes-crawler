import { describe, expect, it } from 'vitest';
import { crawlPortrait, encounterPortrait } from '../../src/render/encounter-portrait.ts';
import { drawFigure } from '../../src/render/figure-draw.ts';
import { figureOf, monsterFigureOf } from '../../src/render/figure-view.ts';
import { data, standardBattle, who } from '../game/combat/helpers.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';

describe('NPC silhouettes', () => {
  it('keeps all eight golems distinct, still and upright, from encounter to fight', () => {
    const golems = data.content.monsterCombat.filter((m) => m.id.endsWith('-golem'));
    expect(golems).toHaveLength(8);
    const designs = golems.map(({ id }) => {
      const b = standardBattle([[id]]);
      const figure = figureOf(data, who(b, 'foe-0-0'));
      expect(encounterPortrait(data, [[id]])[0]).toMatchObject({ figure, motion: 'still' });
      expect(drawFigure(figure, true).transform).toContain('rotate(90');
      return JSON.stringify(drawFigure(figure, false, { fight: true }).parts);
    });
    expect(new Set(designs).size).toBe(8);
  });

  it.each([
    ['hydra', 'giant-rattlesnake', 'chimera', 'manticore'],
    ['raised-skeleton', 'mummy', 'ghoul', 'zombie', 'lich', 'grave-knight'],
    ['vampire', 'paladin', 'bound-orc-guard', 'bound-goblin-sentry', 'human-raider'],
    ['werewolf', 'gnoll', 'beastman-trooper', 'death-hare-beastman'],
    ['giant-ant', 'giant-scorpion', 'giant-black-widow', 'giant-fly'],
  ])('separates %s from similar silhouettes', (...ids) => {
    const paths = ids.map((id) =>
      JSON.stringify(drawFigure(monsterFigureOf(data, id), false).parts),
    );
    expect(new Set(paths).size).toBe(ids.length);
  });

  it('gives every Chrome combatant source a crawl figure, even when an image fails', () => {
    const { figures } = ctx.crawl;
    expect(new Set(Object.keys(figures.npc))).toEqual(new Set(ctx.data.npcs.map((m) => m.id)));
    expect(new Set(Object.keys(figures.creature))).toEqual(
      new Set(ctx.content.creatures.map((m) => m.id)),
    );
    expect(new Set(Object.keys(figures.machine))).toEqual(
      new Set(ctx.content.machines.map((m) => m.id)),
    );
  });

  it('gives each leader a distinct large figure ahead of its own guards', () => {
    const leaders = [...ctx.ladder.rungs, ...ctx.ladder.magic.rungs];
    const shapes = leaders.map((rung) => {
      const group = crawlPortrait(ctx, {
        foes: rung.guards,
        count: typeof rung.guards.count === 'number' ? rung.guards.count : 1,
        rung: rung.id,
        sentry: rung.core,
        key: null,
      });
      expect(group.at(-1)).toMatchObject({ figure: { shape: rung.figure, large: true }, depth: 2 });
      expect(group[0]?.figure).not.toMatchObject({ shape: rung.figure });
      const boss = group.at(-1);
      if (!boss) throw new Error(rung.id);
      for (const guard of group.slice(0, -1)) {
        expect(guard.x).toBeGreaterThanOrEqual(0);
        expect(guard.x + guard.size).toBeLessThanOrEqual(320);
        expect(guard.x + guard.size <= boss.x || guard.x >= boss.x + boss.size).toBe(true);
      }
      return rung.figure;
    });
    expect(new Set(shapes).size).toBe(leaders.length);
  });
});
