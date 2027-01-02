import { describe, expect, it } from 'vitest';
import { artisanLines, modLines, upkeepLines } from '../../src/render/workshop-rows.ts';
import { data, member, world } from '../game/world/helpers.ts';

describe('the workshop’s rows (docs/rules-adaptation.md, Crafting and modifying gear)', () => {
  it('list the party’s weapons and armor, each at its place in its owner’s pack', () => {
    const w = world();
    for (const m of w.members) m.character.inventory = [];
    const grukk = member(w, 'Grukk');
    grukk.character.inventory = [
      { id: 'torch', quantity: 1, location: 'stowed' },
      { id: 'mace', quantity: 1, location: 'readied' },
      { id: 'buff-coat', quantity: 1, location: 'worn' },
    ];
    expect(modLines(w, data).map((l) => [l.line, l.owner.id, l.index])).toEqual([
      ['Grukk: Mace (readied)', grukk.id, 1],
      ['Grukk: Buff Coat · AC 12, light (worn)', grukk.id, 2],
    ]);
  });

  it('say who keeps the gear up, and what needs it', () => {
    const w = world();
    for (const m of w.members) {
      m.character.inventory = [];
      m.character.foci = [];
      delete m.character.skills.craft;
    }
    expect(artisanLines(w, data)).toEqual([]);
    const snag = member(w, 'Snag');
    snag.character.skills.craft = 2;
    snag.character.inventory = [
      { id: 'mace', quantity: 1, location: 'stowed', quality: 'jury-rigged' },
      { id: 'mace', quantity: 1, location: 'stowed' },
    ];
    expect(artisanLines(w, data)[0]).toMatch(/^Snag can maintain \d+$/);
    expect(upkeepLines(w, data).map((u) => u.line)).toEqual(['Snag: Mace (jury-rigged, stowed)']);
  });
});
