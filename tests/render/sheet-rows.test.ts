import { describe, expect, it } from 'vitest';
import type { Operator } from '../../src/data/schemas/cwn/index.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import {
  cyberRows,
  gearRows,
  knownMagic,
  sheetTabs,
  strainText,
} from '../../src/render/sheet-rows.ts';
import { createRng } from '../../src/rules/rng.ts';
import { graced, mage, summoner } from '../game/cwn/mage-fixture.ts';
import { hacker, inside } from '../game/cwn/net/helpers.ts';
import { ctx, operator } from '../game/cwn/wastes/helpers.ts';

const world = (...ops: Operator[]) => newWastesWorld(ctx, ops, createRng('sheet'));
const plain = (patch: Partial<Operator> = {}) =>
  operator('a', { cyber: [], syndromes: [], programs: [], deck: null, ...patch });
const tabs = (o: Operator, ...more: Operator[]) =>
  sheetTabs(ctx, world(o, ...more), o).map((t) => t.key);

describe('the tabs of an operator’s sheet', () => {
  it('are the sheet and the gear, and what else the operator has', () => {
    expect(tabs(plain())).toEqual(['sheet', 'gear']);
    expect(tabs(hacker(), plain())).toEqual(['sheet', 'gear', 'cyber', 'deck', 'give']);
    const caster = mage({ cyber: [] });
    const lit = newWastesWorld(ctx, [caster], createRng('sheet'), true);
    expect(sheetTabs(ctx, lit, caster).map((t) => t.key)).toContain('magic');
    const stick = { kind: 'gear' as const, id: 'memory-stick', quantity: 1 };
    expect(tabs(plain({ inventory: [stick] }))).toContain('deck');
  });

  it('leave out giving in a fight', () => {
    const w = world(plain(), hacker());
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(sheetTabs(ctx, w, plain()).map((t) => t.key)).not.toContain('give');
  });
});

describe('the gear', () => {
  const armor = (id: string, quantity = 1, serial?: string) => ({
    kind: 'armor' as const,
    id,
    quantity,
    ...(serial && { serial }),
  });
  const [suit, other] = ctx.data.armor.filter((a) => a.kind !== 'accessory').map((a) => a.id);
  const extra = ctx.data.armor.find((a) => a.kind === 'accessory')?.id ?? '';

  it('puts what is worn and the deck in use first, then the pack', () => {
    const o = plain({
      worn: suit as string,
      deck: 'beowulf',
      inventory: [
        armor(suit as string, 3),
        { kind: 'deck', id: 'beowulf', quantity: 1 },
        { kind: 'deck', id: 'scrap-deck', quantity: 1 },
        armor(other as string),
        armor(extra),
        { kind: 'gear', id: 'memory-stick', quantity: 2 },
      ],
    });
    const rows = gearRows(ctx, world(o), o);
    expect(rows.map((r) => r.equip?.label ?? null)).toEqual([
      'Take off',
      'Put away',
      null,
      'Use deck',
      'Wear',
      null,
      null,
    ]);
    expect(rows[0]?.line).toMatch(/ · Worn$/);
    expect(rows[0]?.equip?.id).toBeNull();
    expect(rows[1]?.line).toMatch(/ · In use$/);
    expect(rows[2]?.line).toMatch(/^2× /);
    expect(rows[6]?.line).toMatch(/^2× Memory Stick/);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });

  it('is only the pack with nothing worn and no deck in use', () => {
    const o = plain({ worn: null, inventory: [armor(suit as string)] });
    expect(gearRows(ctx, world(o), o).map((r) => r.equip?.label)).toEqual(['Wear']);
  });

  it('can’t be changed in a crawl', () => {
    const w = inside();
    const o = w.crew[0] as Operator;
    expect(gearRows(ctx, w, o).every((r) => r.equip === null)).toBe(true);
  });
});

describe('the cyberware', () => {
  it('says what is wrong with a system and when its upkeep is due, then the syndromes', () => {
    const syndrome = ctx.data['chrome-syndromes'][0];
    const o = plain({
      cyber: [
        { id: 'cranial-jack', complication: 'It hums' },
        { id: 'cybereyes', complication: null },
        { id: 'lost-part', complication: null },
      ],
      syndromes: [syndrome?.id ?? '', 'forgotten'],
    });
    const w = world(o);
    w.cyberCare = {
      'a:cranial-jack': { due: 9, malfunction: 'Loose wire' },
      'a:cybereyes': { due: 4, malfunction: null },
    } as unknown as typeof w.cyberCare;
    const rows = cyberRows(ctx, w, o);
    expect(rows[0]?.line).toMatch(/ · malfunctioning$/);
    expect(rows[0]?.text.slice(0, 2)).toEqual([
      'Malfunctioning: Loose wire.',
      'Complication: It hums.',
    ]);
    expect(rows[1]?.text.at(-1)).toBe('Upkeep is due on day 4.');
    expect(rows[2]?.name).toBe('lost-part');
    expect(rows[3]?.text).toEqual([syndrome?.text]);
    expect(rows[4]).toMatchObject({ line: 'Chrome syndrome: forgotten', text: [] });
    expect(strainText(ctx, o)).toMatch(
      /^System Strain [\d.]+ of \d+ permanent · Alienation 0 of \d+$/,
    );
  });
});

describe('the magic known', () => {
  it('marks a prepared spell and an art gone dark', () => {
    const rows = knownMagic(ctx, mage({ prepared: ['blast'] }));
    expect(rows.find((r) => r.key === 'Spell-blast')?.line).toBe('Spell: Blast · prepared');
    expect(rows.find((r) => r.key === 'Spell-stun')?.line).toBe('Spell: Stun');
    const art = ctx.data['graced-arts'][0];
    const lit = knownMagic(ctx, graced([art?.id ?? '', 'lost-art']));
    expect(lit[0]?.text).toEqual([art?.text]);
    expect(lit[1]).toMatchObject({ name: 'lost-art', text: [] });
    const chromed = graced([art?.id ?? ''], {
      cyber: ['dermal-armor-ii', 'cranial-jack', 'cybereyes'].map((id) => ({
        id,
        complication: null,
      })),
    });
    expect(knownMagic(ctx, chromed)[0]?.line).toMatch(/ · dark$/);
  });

  it('gives each spirit design its form and powers', () => {
    const form = ctx.data['spirit-forms'][0];
    const power = ctx.data['spirit-powers'][0];
    const design = {
      id: 'd1',
      name: 'Cinder',
      form: form?.id ?? '',
      powers: [power?.id ?? '', 'x'],
    };
    const odd = { id: 'd2', name: 'Echo', form: 'no-form', powers: [] };
    const o = summoner({ designs: [design, odd] as unknown as Operator['designs'] });
    expect(knownMagic(ctx, o)).toEqual([
      {
        key: 'design-d1',
        name: 'Cinder',
        line: `Spirit: Cinder · ${form?.name}`,
        text: [`${form?.name}.`, `${power?.name}: ${power?.text}`, 'x'],
      },
      { key: 'design-d2', name: 'Echo', line: 'Spirit: Echo · no-form', text: ['no-form.'] },
    ]);
  });
});
