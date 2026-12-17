import { describe, expect, it } from 'vitest';
import { stow, stowGrimoire } from '../../src/game/cwn/wastes/magic-items.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { hackRows, magicRows } from '../../src/render/kit-rows.ts';
import { createRng } from '../../src/rules/rng.ts';
import { graced, mage, summoner } from '../game/cwn/mage-fixture.ts';
import { operator, tinyCtx as ctx } from '../game/cwn/wastes/helpers.ts';
import { townCtx } from '../game/cwn/wastes/town.ts';

const world = (...crew: ReturnType<typeof operator>[]) =>
  newWastesWorld(ctx, crew, createRng('kit'), true);

describe('the Magic tab’s rows', () => {
  it('sums up each caster, and whoever is strained or infected', () => {
    const w = world(
      mage({ id: 'm', name: 'Mira' }),
      summoner({ id: 's', name: 'Sid' }),
      graced([], { id: 'g', name: 'Gil' }),
      operator('a'),
      operator('b'),
      operator('c'),
    );
    w.strain = { a: 2 };
    w.infected = ['b'];
    const rows = magicRows(ctx, w, 'm');
    expect(rows.map((r) => r.line)).toEqual([
      expect.stringMatching(/^Mira · Effort \d of \d$/),
      expect.stringMatching(/^Sid · Summoner Effort \d of \d$/),
      expect.stringMatching(/^Gil · \d art points free$/),
      'a · 2 System Strain',
      'b · Infected',
    ]);
    expect(rows[0]).toMatchObject({ key: 'crew-m', name: 'Mira', is: { kind: 'crew' } });
  });

  it('tells what each item is, how it stands, and what can be done with it', () => {
    const w = world(mage({ id: 'm', name: 'Mira' }));
    stow(ctx, w, 'wand-blast', true).linked = 'm';
    stow(ctx, w, 'mending-draught', false);
    stow(ctx, w, 'ward-luck-1', true).linked = 'dead';
    stow(ctx, w, 'gone', true);
    stowGrimoire(w, 'blast');
    stowGrimoire(w, 'gone');
    const [, wand, draught, ward, gone, book, lost] = magicRows(ctx, w, 'm');
    expect(wand?.line).toMatch(/ · \d+ charges · linked to Mira$/);
    expect(wand?.text[0]).toMatch(/charges · linked to Mira\.$/);
    expect(wand?.is).toEqual({
      kind: 'item',
      unknown: false,
      linked: true,
      elixir: false,
      wand: true,
    });
    expect(draught).toMatchObject({ name: 'an unknown elixir', text: [] });
    expect(draught?.is).toMatchObject({ unknown: true, linked: false, elixir: true, wand: false });
    expect(ward?.line).toContain('linked to someone gone');
    expect(gone).toMatchObject({ name: 'gone', text: [] });
    expect(book?.line).toMatch(/^Grimoire of Blast · Mira: 0 of \d+ shifts$/);
    expect(lost?.name).toBe('Grimoire of gone');
    w.stash.grimoires = w.stash.grimoires.map((g) => ({ ...g, studied: { m: 2 } }));
    expect(magicRows(ctx, w, 'm')[5]?.line).toContain('Mira: 2 of');
    expect(magicRows(ctx, w, 'nobody')[5]?.line).toBe('Grimoire of Blast');
  });
});

describe('the Hacking tab’s rows', () => {
  const deck = {
    deck: 'scrap-deck',
    inventory: [{ kind: 'deck' as const, id: 'scrap-deck', quantity: 1 }],
  };

  it('lists who has a deck, and paydata with who buys it here', () => {
    const w = world(operator('a', deck), operator('b'));
    w.access = { a: 3 };
    w.stash.paydata = [{ site: 'the-silo', value: 5000 }];
    w.position = { col: 3, row: 2 };
    const rows = hackRows(ctx, w);
    expect(rows.map((r) => r.line)).toEqual([
      'a · Scrap Deck · Access 3 today',
      'Paydata from the-silo · $5,000',
    ]);
    expect(rows[1]?.text[1]).toBe('Sold at trade posts and city gates.');
    w.position = { col: 1, row: 1 };
    expect(hackRows(ctx, w)[1]).toMatchObject({
      text: ['Worth $5,000.'],
      is: { kind: 'paydata', at: 0, takes: ['credits'] },
    });
  });

  it('lists everyone at a codesmith, and sells for scrap or bullets at its trade post', () => {
    const w = world(operator('a', deck), operator('b'));
    w.stash.paydata = [{ site: 'the-silo', value: 5000 }];
    w.position = { col: 3, row: 1 };
    w.access = {};
    const rows = hackRows(townCtx, w);
    expect(rows.map((r) => r.line)).toContain('b · no deck · Access 0 today');
    expect(rows.at(-1)?.is).toMatchObject({ takes: ['scrap', 'bullets'] });
  });
});
