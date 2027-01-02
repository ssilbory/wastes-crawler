import { describe, expect, it } from 'vitest';
import type { InventoryEntry } from '../../src/game/character/items.ts';
import { commandsFor, type Command } from '../../src/game/combat/commands.ts';
import type { Attack, Battle, Combatant } from '../../src/game/combat/types.ts';
import {
  ordersIn,
  ordersOf,
  splitCost,
  tabsOf,
  weaponsOf,
  type Order,
} from '../../src/render/fight-orders.ts';
import { data, standardBattle, who } from '../game/combat/helpers.ts';

const THUG = 'thug-or-militia';
const offered = (b: Battle, actor: Combatant) => ordersOf(b, actor, commandsFor(b, actor));
const names = (orders: readonly Order[]) => orders.map((o) => o.name);
const command = (key: string, extra: Partial<Command> = {}): Command => ({
  ...{ key, group: 'magic', label: key, choices: [{ label: key, action: { kind: 'wait' } }] },
  ...extra,
});

function carry(c: Combatant, ...lines: InventoryEntry[]) {
  const ch = c.character as NonNullable<Combatant['character']>;
  c.character = { ...ch, inventory: [...ch.inventory, ...lines] };
}

/** Fizzwick with every spell and art, and something of every kind in hand. */
function everything() {
  const b = standardBattle([[THUG, THUG], [THUG]]);
  const mage = who(b, 'Fizzwick');
  const of = (source: string) =>
    data.content.combatMagic.filter((m) => m.source === source).map((m) => m.id);
  const spells = of('spell');
  Object.assign(mage.caster as object, {
    ...{ level: 10, effortMax: 30, spellsLeft: 9, canCast: true },
    ...{ prepared: spells, known: spells, arts: of('art') },
  });
  const held = { location: 'readied', quantity: 1, casterLevel: 3 } as const;
  carry(
    mage,
    { ...held, id: 'scroll', spell: 'the-coruscating-coffin' },
    { ...held, id: 'scroll', spell: 'the-wind-of-the-final-repose' },
    { ...held, id: 'arcane-staff', spells: spells.slice(0, 2), charges: 4 },
    { id: 'healing-draught', location: 'readied', quantity: 2 },
  );
  mage.hp = 1;
  who(b, 'Grukk').status = 'dying';
  b.queue = [mage.id, ...b.queue.filter((id) => id !== mage.id)];
  return { b, mage };
}

describe('the tabs of orders', () => {
  it('puts every command in exactly one tab, none lost or given twice', () => {
    const { b, mage } = everything();
    const commands = commandsFor(b, mage);
    const orders = offered(b, mage);
    const actions = (list: readonly (Command | null)[]) =>
      list.flatMap((c) => c?.choices.map((ch) => JSON.stringify(ch.action)) ?? []).sort();
    expect(actions(orders.map((o) => o.command))).toEqual(actions(commands));
    expect(new Set(orders.map((o) => o.key)).size).toBe(orders.length);
    expect(tabsOf(orders)).toEqual(['fight', 'spells', 'arts', 'items']);
    for (const o of orders.filter((x) => x.command?.key.startsWith('magic:'))) {
      const magic = data.content.combatMagic.find((m) => `magic:${m.id}` === o.key);
      expect(o.tab).toBe(magic?.source === 'art' ? 'arts' : 'spells');
    }
    expect(names(ordersIn(orders, 'fight', weaponsOf(mage)[0]?.key)).slice(-4)).toEqual([
      ...['Stabilize', 'Change slot', 'Hold', 'Wait'],
    ]);
  });

  it('keeps the arts of a shape or a companion with the arts, and anything new with the fight', () => {
    const b = standardBattle([[THUG]]);
    const snag = who(b, 'Snag');
    const orders = ordersOf(b, snag, [
      ...['bind', 'howl', 'shift', 'gear', 'end-mist', 'something-new'].map((k) => command(k)),
      command('magic:no-such-magic'),
    ]);
    const tab = (key: string) => orders.find((o) => o.key === key)?.tab;
    expect(['bind', 'howl', 'shift'].map(tab)).toEqual(['arts', 'arts', 'arts']);
    expect(['gear', 'end-mist', 'something-new'].map(tab)).toEqual(['items', 'fight', 'fight']);
    expect(tab('magic:no-such-magic')).toBe('spells');
  });

  it('gives a fighter in mist the one order there is', () => {
    const b = standardBattle([[THUG]]);
    const snag = who(b, 'Snag');
    snag.misted = true;
    const orders = offered(b, snag);
    expect(names(orders)).toEqual(['Take form again']);
    expect(tabsOf(orders)).toEqual(['fight']);
  });
});

describe('the orders of a weapon', () => {
  it('shows one weapon’s attacks at a time, each weapon once', () => {
    const b = standardBattle([[THUG]]);
    const snag = who(b, 'Snag');
    const weapons = weaponsOf(snag);
    expect(new Set(weapons.map((w) => w.key)).size).toBe(weapons.length);
    const [spear] = weapons;
    const orders = offered(b, snag);
    const first = ordersIn(orders, 'fight', spear?.key);
    expect(names(first).slice(0, 2)).toEqual(['Attack', 'Throw']);
    expect(first.every((o) => o.weapon === undefined || o.weapon === spear?.key)).toBe(true);
    // Every other order stands with any weapon, and nine at most fit the number keys.
    for (const w of weapons) {
      const own = ordersIn(orders, 'fight', w.key);
      expect(names(own)).toContain('Wait');
      expect(own.length).toBeLessThanOrEqual(9);
    }
  });

  it('keeps Attack first, with nothing to give, while no one is in reach', () => {
    const b = standardBattle([[THUG]]);
    const snag = who(b, 'Snag');
    const melee = snag.attacks.find((a) => a.mode === 'melee') as Attack;
    snag.attacks = [{ ...melee, id: 'club', name: 'Club' }];
    Object.assign(who(b, 'foe-0-0'), { row: 1 });
    const [first, second] = ordersIn(offered(b, snag), 'fight', 'club:Club');
    expect(first).toMatchObject({ name: 'Attack', note: 'no one in reach', command: null });
    expect(second?.name).toBe('Total Defense');
    // A weapon only ever thrown says so.
    who(b, 'foe-0-0').status = 'dead';
    snag.attacks = [{ ...melee, id: 'dart', name: 'Dart', mode: 'thrown' }];
    expect(ordersIn(offered(b, snag), 'fight', 'dart:Dart')[0]).toMatchObject({
      name: 'Throw',
      command: null,
    });
  });

  it('keeps the blow apart from Smite the Wicked, and says which smite is thrown', () => {
    const b = standardBattle([[THUG]]);
    const snag = who(b, 'Snag');
    snag.caster = { ...(who(b, 'Fizzwick').caster as NonNullable<Combatant['caster']>) };
    Object.assign(snag.caster, { arts: ['smite-the-wicked'], effortMax: 3, known: [] });
    const spear = weaponsOf(snag)[0]?.key;
    const first = ordersIn(offered(b, snag), 'fight', spear).slice(0, 4);
    expect(names(first)).toEqual(['Attack', 'Throw', 'Smite', 'Smite']);
    expect(first.map((o) => o.note)).toEqual([undefined, undefined, undefined, 'thrown']);
  });
});

describe('why an attack has no one to strike', () => {
  const bow = { id: 'bow', name: 'Bow', mode: 'ranged', twoHanded: true } as const;
  /** Snag in the front with one weapon, and what its greyed attack says. */
  function why(attack: Partial<Attack>, change: (b: Battle, snag: Combatant) => void) {
    const b = standardBattle([[THUG]]);
    const snag = who(b, 'Snag');
    const melee = snag.attacks.find((a) => a.mode === 'melee') as Attack;
    snag.attacks = [{ ...melee, ...attack }];
    change(b, snag);
    const [first] = offered(b, snag);
    return first?.command === null && first.note;
  }
  const foe = (change: Partial<Combatant>) => (b: Battle) =>
    void Object.assign(who(b, 'foe-0-0'), change);

  it('says no one is in reach only of a foe out of a melee weapon’s reach', () => {
    expect(why({}, foe({ row: 1 }))).toBe('no one in reach');
    // From the rear, without a long weapon.
    expect(why({ reach: false }, (_, snag) => void (snag.row = 1))).toBe('no one in reach');
    for (const change of [{ misted: true }, { amber: true }, { status: 'dead' as const }])
      expect(why({}, foe(change as Partial<Combatant>))).toBe('no one to strike');
    expect(
      why({}, (b, snag) => {
        snag.beast = true;
        foe({ beastWard: true })(b);
      }),
    ).toBe('no one to strike');
  });

  it('says so of the blinded, who can’t shoot or throw', () => {
    const blind = (_: Battle, snag: Combatant) => void (snag.blindRounds = 2);
    expect(why(bow, blind)).toBe('blinded');
    expect(why({ mode: 'thrown' }, blind)).toBe('blinded');
    // They still swing, at a disadvantage.
    expect(why({}, blind)).toBe(false);
  });

  it('says a foe is too close for a bow in two hands, but not with Deadeye', () => {
    expect(why(bow, () => {})).toBe('a foe is too close');
    expect(why(bow, (_, snag) => void (snag.rangedInMelee = 0))).toBe(false);
    expect(why({ ...bow, twoHanded: false }, () => {})).toBe(false);
  });

  it('is neutral when nothing else tells', () => {
    expect(why(bow, foe({ status: 'dead' }))).toBe('no one to strike');
    expect(why({ mode: 'thrown' }, foe({ misted: true }))).toBe('no one to strike');
  });
});

describe('held magic and potions', () => {
  it('has an order for each held spell and potion, then whom it is for', () => {
    const { b, mage } = everything();
    const items = ordersIn(offered(b, mage), 'items', undefined);
    expect(names(items)).toEqual([
      'Ready or stow',
      'Healing Draught',
      'Scroll of The Coruscating Coffin (caster level 3)',
      'Scroll of The Wind of the Final Repose (caster level 3)',
      'The Coruscating Coffin',
      'The Wind of the Final Repose',
    ]);
    expect(items[4]?.note).toMatch(/^Staff of .*4 charges\)$/);
    expect(items[2]?.note).toBeUndefined();
    const labels = (at: number) => items[at]?.command?.choices.map((c) => c.label);
    expect(labels(1)).toEqual(['Grukk', 'Fizzwick']);
    expect(labels(2)?.[0]).toBe('Thug or Militia [1-1]');
    expect(labels(3)).toEqual(['Row 1', 'Row 2']);
    expect(labels(5)).toEqual(['Row 1', 'Row 2']);
    expect(items[4]?.command?.choices.every((c) => c.action.kind === 'invoke')).toBe(true);
    expect(items[4]?.command?.label).toBe(items[4]?.name);
  });

  it('names an ally a draught is poured for', () => {
    const { b, mage } = everything();
    const draught = {
      label: 'Healing Draught to Grukk',
      targetId: 'pc-1',
      of: { key: '4', item: 'Healing Draught' },
      action: { kind: 'potion' as const, item: 4, target: 'pc-1' },
    };
    const [order] = ordersOf(b, mage, [
      command('potion', { group: 'gear', label: 'Drink', choices: [draught] }),
    ]).filter((o) => o.tab === 'items');
    expect(order?.command?.choices[0]?.label).toBe('Grukk');
  });
});

describe('what an order costs', () => {
  it('takes the strain out of a label, to be shown whole', () => {
    expect(splitCost('Echo (1 System Strain per extra attack)')).toEqual({
      name: 'Echo',
      cost: '1 System Strain per extra attack',
    });
    expect(
      splitCost('The Howl of Light (overcast, risk of System Strain or injury) (2 System Strain)'),
    ).toEqual({
      name: 'The Howl of Light',
      cost: 'overcast, risk of System Strain or injury, 2 System Strain',
    });
    expect(splitCost('Thug (rival)')).toEqual({ name: 'Thug (rival)', cost: '' });
  });

  it('warns of a held spell’s own strain on the order, and of a target’s on the target', () => {
    const b = standardBattle([[THUG]]);
    const snag = who(b, 'Snag');
    const of = { key: '0:echo', item: 'Wand' };
    const [order] = ordersOf(b, snag, [
      command('invoke', {
        choices: [
          {
            label: 'Wand: Snag (2 System Strain to Snag) (1 System Strain per extra attack)',
            of,
            action: { kind: 'invoke', item: 0, spell: 'echo', target: 'pc-0' },
          },
        ],
      }),
    ]).filter((o) => o.tab === 'items');
    expect(order?.cost).toBe('1 System Strain per extra attack');
    expect(order?.command?.choices[0]?.label).toContain('2 System Strain to Snag');
  });
});
