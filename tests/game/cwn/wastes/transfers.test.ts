import { expect, it } from 'vitest';
import { stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { jackIn } from '../../../../src/game/cwn/net/session.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { moveCode } from '../../../../src/game/cwn/wastes/storage.ts';
import { transfer } from '../../../../src/game/cwn/wastes/transfers.ts';
import { nth } from '../combat/helpers.ts';
import { hacker, inside, netCtx, s } from '../net/helpers.ts';
import { operator } from './helpers.ts';

const ctx = netCtx();
const deck = { kind: 'deck' as const, id: 'scrap-deck', quantity: 1 };
const stick = { kind: 'gear' as const, id: 'memory-stick', quantity: 1 };
const suit = { kind: 'armor' as const, id: 'street-leathers', quantity: 1 };
const code = { kind: 'program' as const, id: 'stun' };
const sender = () =>
  hacker({
    inventory: [stick, deck, suit],
    worn: suit.id,
    deck: deck.id,
    loaded: ['stun', 'avatar'],
  });
const receiver = () => operator('b', { inventory: [deck], deck: deck.id });
const ready = () => inside(ctx, [sender(), receiver()]);

it('splits and merges stacks in a site and removes only the last equipped copy', () => {
  const w = ready();
  const a = nth(w.crew, 0);
  nth(w.crew, 1).inventory.push(stick);
  a.inventory = [...a.inventory.filter((i) => i.kind !== 'deck'), { ...deck, quantity: 2 }];
  expect(transfer(ctx, w, s(), 'h', 'b', deck)).toBeNull();
  expect(w.crew[0]?.deck).toBe(deck.id);
  expect(w.crew[0]?.loaded).toEqual(a.loaded);
  expect(transfer(ctx, w, s(), 'h', 'b', deck)).toBeNull();
  expect(w.crew[0]).toMatchObject({ deck: null, loaded: [], programs: a.programs, worn: suit.id });
  expect(w.crew[1]?.inventory).toEqual([{ ...deck, quantity: 3 }, stick]);
  expect(transfer(ctx, w, s(), 'h', 'b', suit)).toBeNull();
  expect(w.crew[0]?.worn).toBeNull();
  expect(w.crew[1]?.inventory).toContainEqual(suit);
  expect(w.crawl?.minutes).toBe(0);
});

it('moves owned code and its origin between decks, removing the sender’s loaded copy', () => {
  const w = ready();
  expect(transfer(ctx, w, s(), 'h', 'b', code)).toBeNull();
  expect(w.crew[0]?.loaded).toEqual(['avatar']);
  expect(w.crew[0]?.programs.some((p) => p.id === code.id)).toBe(false);
  expect(w.crew[1]).toMatchObject({
    loaded: ['stun'],
    programs: [{ id: 'stun', kind: 'verb', from: 'bought' }],
  });
  expect(w.crawl?.minutes).toBe(0);
  expect(moveCode(ctx, w, s(), 'h', 'avatar', 'stick')).toBeNull();
  expect(transfer(ctx, w, s(), 'h', 'b', stick)).toContain('Empty');
  expect(transfer(ctx, w, s(), 'h', 'b', { ...code, id: 'avatar' })).toBeNull();
  expect(w.crew[0]?.onStick).toEqual([]);
  expect(w.crew[1]?.loaded).toEqual(['stun', 'avatar']);
  expect(w.crawl?.minutes).toBe(15);
});

it('keeps both inventories intact on invalid transfers, combat, and live connections', () => {
  const w = ready();
  const before = structuredClone(w.crew);
  expect(transfer(ctx, w, s(), 'h', 'h', deck)).toContain('another');
  expect(transfer(ctx, w, s(), 'h', 'absent', deck)).toContain('another');
  expect(transfer(ctx, w, s(), 'absent', 'b', deck)).toContain('another');
  expect(transfer(ctx, w, s(), 'b', 'h', suit)).toContain('No such item');
  expect(transfer(ctx, w, s(), 'b', 'h', code)).toContain('No such program');
  expect(transfer(ctx, w, s(), 'h', 'b', { ...code, id: 'blind' })).toContain('rig');
  stepCrew(ctx, w, s(), 'forward');
  stepCrew(ctx, w, s(), 'forward');
  expect(jackIn(ctx, w, 'h', { wireless: null, remote: false })).toBeNull();
  expect(transfer(ctx, w, s(), 'b', 'h', deck)).toContain('Jack out');
  expect(moveCode(ctx, w, s(), 'h', 'stun', 'stick')).toContain('Jack out');
  if (!w.crawl) throw Error();
  w.net = null;
  w.crawl.hacker = { id: 'h', level: 0, at: { x: 0, y: 0 } };
  expect(transfer(ctx, w, s(), 'h', 'b', suit)).toContain('crew');
  w.crawl.fight = { key: null, foes: null, count: 1, sentry: 'gun', rung: null };
  expect(transfer(ctx, w, s(), 'h', 'b', suit)).toContain('encounter');
  w.over = true;
  expect(transfer(ctx, w, s(), 'h', 'b', suit)).toContain('over');
  expect(w.crew).toEqual(before);
});

it('requires free Memory and maintenance room, including paydata, before transferring ownership', () => {
  const a = sender();
  a.programs = [{ id: 'stun', kind: 'verb', from: 'written' }];
  const w = newWastesWorld(ctx, [a, operator('b')], s());
  const send = () => transfer(ctx, w, s(), 'h', 'b', code);
  expect(send()).toContain('needs a deck');
  const b = receiver();
  w.crew[1] = b;
  b.programs = a.programs;
  expect(send()).toContain('already owns');
  b.programs = [{ id: 'door', kind: 'subject', from: 'written' }];
  expect(send()).toContain('maintain');
  b.programs = [];
  b.skills.program = 1;
  w.stash.paydata = Array.from({ length: 8 }, () => ({ holder: 'b', site: 'test-site', value: 1 }));
  expect(send()).toContain('paydata');
  expect(w.crew[0]?.programs).toEqual(a.programs);
  w.stash.paydata.pop();
  expect(send()).toBeNull();
  expect(w.crew[1]?.programs).toEqual(a.programs);
});

it('rejects stale loadouts in a site when the deck is missing', () => {
  const w = ready();
  const a = nth(w.crew, 0);
  a.inventory = [stick];
  expect(transfer(ctx, w, s(), 'h', 'b', code)).toContain('rig');
  expect(moveCode(ctx, w, s(), 'h', 'stun', 'stick')).toContain('rig');
});

it('hands a modded unit over whole, never merged into a plain stack', () => {
  const modded = { ...suit, serial: 's1', mods: [{ id: 'customized' }] };
  const w = newWastesWorld(
    ctx,
    [
      operator('a', { inventory: [suit, modded], worn: suit.id, wornSerial: 's1' }),
      operator('b', { inventory: [suit] }),
    ],
    s(),
  );
  expect(transfer(ctx, w, s(), 'a', 'b', { kind: 'armor', id: suit.id, serial: 's2' })).toBe(
    'No such item.',
  );
  expect(transfer(ctx, w, s(), 'a', 'b', modded)).toBeNull();
  expect(nth(w.crew, 0)).toMatchObject({ inventory: [suit], worn: null });
  expect(nth(w.crew, 1).inventory).toEqual([suit, modded]);
  expect(transfer(ctx, w, s(), 'a', 'b', suit)).toBeNull();
  expect(nth(w.crew, 1).inventory).toEqual([{ ...suit, quantity: 2 }, modded]);
});
