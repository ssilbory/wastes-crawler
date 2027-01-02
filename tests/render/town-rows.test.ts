import { describe, expect, it } from 'vitest';
import { enterRegion } from '../../src/game/world/enter-region.ts';
import { acceptQuest } from '../../src/game/world/quest-board.ts';
import type { World } from '../../src/game/world/types.ts';
import { boardRows, boutRows, coachRows, mountOffers } from '../../src/render/town-rows.ts';
import { data, world } from '../game/world/helpers.ts';

const at = (region: string, col: number, row: number): World => {
  const w = world();
  enterRegion(w, region, { col, row });
  w.position = { col, row };
  return w;
};
const row = <T extends { key: string }>(rows: T[], key: string): T => {
  const r = rows.find((x) => x.key === key);
  if (!r) throw new Error(`no row ${key}`);
  return r;
};

describe('what a town has on offer (docs/rules-adaptation.md, Mounts; Quests; Coach routes)', () => {
  it('lists the market’s mounts with their work, load and price', () => {
    const rows = mountOffers(world(), data);
    expect(rows).toHaveLength(data.content.mountRules.mounts.length);
    const elk = rows.find((r) => r.name === 'Riding Elk');
    expect(elk?.text[0]).toBe('Riding mount: carries gear, stays out of fights');
    expect(elk?.text[1]).toMatch(/^carries \d+ ridden, \d+ unridden$/);
    const goat = rows.find((r) => r.name === 'Riding Goat');
    expect(goat?.line).toMatch(/ · small riders only$/);
    expect(goat?.text).toContain('small riders only');
    expect(rows.find((r) => r.name === 'Pack Bison')?.text[1]).toMatch(/^carries \d+$/);
  });

  it('lists the coaches and the arena’s bouts', () => {
    const w = world();
    expect(coachRows(w, data)[0]).toMatchObject({
      name: 'To Scrapmarch',
      line: 'To Scrapmarch · 15 crowns a passenger',
    });
    const bouts = boutRows(w, data);
    expect(bouts.some((b) => b.line.includes('to yield'))).toBe(true);
    expect(bouts.some((b) => b.line.includes('to the death'))).toBe(true);
    expect(bouts[0]?.text[0]).toMatch(/^fee [\d.]+ crowns, prize [\d.]+ crowns · /);
  });

  it('lists each giver’s quests by where they stand', () => {
    const w = world();
    const line = (key: string) => row(boardRows(w, data), key).line;
    expect(line('bandit-camp')).toBe('The Raider Camp · Reeve Halda · new');
    expect(row(boardRows(w, data), 'bandit-camp')).toMatchObject({ state: 'open' });
    expect(line('necromancer-ysolde')).toBe('Ysolde the Necromancer · no work now');
    acceptQuest(w, data, 'bandit-camp');
    expect(line('bandit-camp')).toBe('The Raider Camp · Reeve Halda · taken on');
    expect(row(boardRows(w, data), 'bandit-camp').state).toBeNull();
    expect(row(boardRows(w, data), 'bandit-camp').text).toHaveLength(3);
    const quest = w.quests['bandit-camp'];
    if (quest) quest.status = 'ready';
    expect(row(boardRows(w, data), 'bandit-camp')).toMatchObject({
      line: 'The Raider Camp · Reeve Halda · done: reward due',
      state: 'ready',
    });
    const blocked = boardRows(w, data).find((r) => r.line.endsWith('not yet'));
    expect(blocked).toMatchObject({ state: null });
    expect(blocked?.text).toHaveLength(3);
  });

  it('puts the Seal first when its fate is the party’s to settle', () => {
    const w = at('dark-lands', 6, 12);
    expect(boardRows(w, data).some((r) => r.seal)).toBe(false);
    w.quests['warlord-falls'] = { status: 'done', step: 2, acceptedDay: 0 };
    w.authority = ['seal-of-command'];
    const seal = row(boardRows(w, data), 'seal');
    expect(seal).toMatchObject({ seal: true, quest: null, giver: { id: 'elder-gorvash' } });
    expect(seal.text[0]).toContain('What becomes of it?');
  });
});
