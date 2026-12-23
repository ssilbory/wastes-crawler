import { describe, expect, it } from 'vitest';
import { commandsFor, type Command } from '../../src/game/combat/commands.ts';
import type { Battle } from '../../src/game/combat/types.ts';
import { sideView } from '../../src/render/arena-view.ts';
import { fightTargets, targetAt } from '../../src/render/fight-targets.ts';
import { standardBattle, who } from '../game/combat/helpers.ts';

const thug = 'thug-or-militia';
const previews = (b: Battle, cmd: Command) =>
  fightTargets(cmd, sideView(b, 'enemy'), sideView(b, 'party'));

describe('fight target previews', () => {
  it('distinguishes identical foes by slot without retargeting a lost choice', () => {
    const b = standardBattle([[thug, thug]]);
    const attack = () =>
      commandsFor(b, who(b, 'Snag')).find((c) => c.group === 'attack') as Command;
    const command = attack();
    const before = previews(b, command);
    expect(before.map((t) => t.position)).toEqual(['Front · Slot 1', 'Front · Slot 2']);
    expect(before.map((t) => t.fighters[0]?.slot.id)).toEqual(['foe-0-0', 'foe-0-1']);
    who(b, 'foe-0-0').status = 'dead';
    expect(previews(b, attack()).map((t) => t.key)).toEqual([before[1]?.key]);
    const far = sideView(b, 'enemy');
    far.rows = [];
    const missing = fightTargets(command, far, sideView(b, 'party'));
    expect(missing.map((t) => t.position)).toEqual(['Off field', 'Off field']);
    expect(targetAt(before, undefined, 'foe-0-0')).toBe(before[0]);
    expect(targetAt(before, before[0], 'foe-0-1')).toBe(before[1]);
    expect(targetAt(missing, before[0], 'foe-0-1')).toBeUndefined();
  });

  it('keeps both live fighters when a rooted foe shares a slot with an advancing one', () => {
    const b = standardBattle([[thug], [thug]]);
    who(b, 'foe-0-0').rootedRounds = 1;
    who(b, 'foe-1-0').row = 0;
    const attack = commandsFor(b, who(b, 'Snag')).find((c) => c.group === 'attack') as Command;
    const targets = previews(b, attack);
    expect(targets.map((t) => t.fighters[0]?.slot.id)).toEqual(['foe-0-0', 'foe-1-0']);
    expect(targets[0]?.position).not.toBe(targets[1]?.position);
    const spell = commandsFor(b, who(b, 'Fizzwick')).find(
      (c) => c.key === 'magic:the-wind-of-the-final-repose',
    ) as Command;
    expect(previews(b, spell)[0]?.fighters).toHaveLength(2);
  });

  it('retains the chosen item and spell when changing field targets', () => {
    const b = standardBattle([[thug], [thug]]);
    const cmd: Command = {
      key: 'invoke',
      group: 'magic',
      label: 'Scrolls and devices',
      choices: [0, 1].flatMap((row) =>
        [0, 1].flatMap((item) =>
          ['first', 'second'].map((spell) => ({
            label: spell,
            action: { kind: 'invoke' as const, item, spell, row },
          })),
        ),
      ),
    };
    const devices = previews(b, cmd);
    expect(targetAt(devices, devices[3], 'foe-1-0')).toBe(devices[7]);
    const potions = previews(b, {
      key: 'potion',
      group: 'gear',
      label: 'Drink',
      choices: ['pc-0', 'pc-1'].flatMap((target) =>
        [0, 1].map((item) => ({
          label: target,
          targetId: target,
          action: { kind: 'potion' as const, item, target },
        })),
      ),
    });
    expect(targetAt(potions, potions[1], 'pc-1')).toBe(potions[3]);
  });

  it('uses visible row occupants, including sleepers, without checking hidden spell defenses', () => {
    const b = standardBattle([Array(8).fill(thug), [thug, thug]]);
    who(b, 'foe-0-1').status = 'asleep';
    who(b, 'foe-1-0').status = 'dead';
    const caster = who(b, 'Fizzwick');
    const spell = commandsFor(b, caster).find(
      (c) => c.key === 'magic:the-wind-of-the-final-repose',
    ) as Command;
    const before = JSON.stringify([b.log, caster.caster, b.queue]);
    const rows = previews(b, spell);
    expect(rows.map((t) => t.position)).toEqual(['Front row · 8 targets', 'Second row · 1 target']);
    expect(rows[0]?.fighters.every((f) => f.far && f.slot.figure)).toBe(true);
    expect(rows[1]?.fighters.map((f) => f.slot.id)).toEqual(['foe-1-1']);
    expect(JSON.stringify([b.log, caster.caster, b.queue])).toBe(before);
    const items: Command = {
      ...spell,
      choices: [0, 1].map((item) => ({
        label: 'Row 1',
        action: { kind: 'invoke', item, spell: 'the-wind-of-the-final-repose', row: 0 },
      })),
    };
    const devices = previews(b, items);
    expect(devices[0]?.key).not.toEqual(devices[1]?.key);
    expect(devices[0]?.fighters).toEqual(rows[0]?.fighters);
  });

  it('keeps ally and ridden mount distinct and leaves other orders alone', () => {
    const b = standardBattle([[thug]]);
    const ally = who(b, 'Grukk');
    const mount = who(b, 'Lirael');
    mount.rider = ally.id;
    mount.row = ally.row;
    mount.column = ally.column;
    const aid: Command = {
      key: 'stabilize',
      group: 'aid',
      label: 'Stabilize',
      choices: [ally, mount].map((t) => ({
        label: t.name,
        targetId: t.id,
        action: { kind: 'stabilize', target: t.id },
      })),
    };
    expect(
      previews(b, aid).map((t) => [t.fighters[0]?.far, t.fighters[0]?.slot.label, t.position]),
    ).toEqual([
      [false, 'Grukk', 'Front · Slot 2'],
      [false, 'Lirael', 'Front · Slot 2'],
    ]);
    for (const group of ['move', 'wait'] as const)
      expect(previews(b, { ...aid, group })).toEqual([]);
    expect(previews(b, { ...aid, choices: [{ label: 'Wait', action: { kind: 'wait' } }] })).toEqual(
      [],
    );
  });
});
