import { describe, expect, it } from 'vitest';
import type { Operator, WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import {
  codeRoom,
  giveRows,
  programNotes,
  programRows,
  takers,
} from '../../src/render/program-rows.ts';
import { hacker, inside, netCtx, s } from '../game/cwn/net/helpers.ts';
import { operator } from '../game/cwn/wastes/helpers.ts';
import { townCtx } from '../game/cwn/wastes/town.ts';

const ctx = netCtx();
const stick = { kind: 'gear' as const, id: 'memory-stick', quantity: 1 };
const deck = { kind: 'deck' as const, id: 'scrap-deck', quantity: 1 };
/** Scrap deck full with eight, one program on the stick, the rest at the rig. */
const packed = (patch: Partial<Operator> = {}) =>
  hacker({
    deck: deck.id,
    inventory: [stick, deck],
    loaded: hacker().loaded.slice(0, 8),
    onStick: ['door'],
    ...patch,
  });
const world = (...ops: Operator[]) => newWastesWorld(townCtx, ops, s());
const of = (w: WastesWorld, o: Operator, id: string) =>
  programRows(ctx, w, o).find((p) => p.id === id);
const buttons = (w: WastesWorld, o: Operator, id: string) =>
  of(w, o, id)?.moves.map((m) => `${m.name}${m.full ? ' (full)' : ''}`);

describe('an operator’s programs', () => {
  it('say where each is and where it can go', () => {
    const o = packed();
    const w = world(o);
    expect(codeRoom(ctx, w, o).full).toEqual({ deck: true, stick: false, rig: false });
    expect(of(w, o, 'stun')?.line).toBe('Stun · verb · on the deck');
    expect(buttons(w, o, 'stun')).toEqual(['Return Stun to rig', 'Offload Stun']);
    expect(buttons(w, o, 'door')).toEqual(['Reload Door (full)', 'Return Door to rig']);
    expect(buttons(w, o, 'blind')).toEqual(['Load Blind (full)', 'Offload Blind']);
    expect(of(w, o, 'blind')?.drops).toBe(true);
    const bare = packed({ inventory: [deck], onStick: [] });
    expect(buttons(world(bare), bare, 'stun')).toEqual(['Return Stun to rig']);
  });

  it('take time to reload in a site, and can’t reach the rig from there', () => {
    const w = inside(ctx, [packed({ loaded: ['stun'] })]);
    const o = w.crew[0] as Operator;
    expect(buttons(w, o, 'door')).toEqual(['Reload Door in 15 minutes']);
    expect(buttons(w, o, 'stun')).toEqual(['Offload Stun']);
    expect(of(w, o, 'blind')).toMatchObject({ moves: [], drops: false });
  });

  it('stay put in a fight, and keep a program the data has lost', () => {
    const o = packed({ programs: [{ id: 'gone', kind: 'verb', from: 'written' }], loaded: [] });
    const w = world(o);
    expect(of(w, o, 'gone')?.text).toEqual(['verb · written · in the rig library']);
    w.over = { text: 'x' } as unknown as WastesWorld['over'];
    expect(of(w, o, 'gone')).toMatchObject({ moves: [], drops: false });
    expect(programNotes(ctx, w, o)).toContain('The game is over.');
  });
});

describe('what to know before moving one', () => {
  it('names what is full and what is missing', () => {
    const o = packed({ onStick: ['door', 'camera', 'turret'] });
    const w = world(o);
    w.stash.paydata.push({ holder: 'h', site: 'test-site', value: 500 });
    const notes = programNotes(ctx, w, o).join(' ');
    expect(notes).toContain('written programs kept up.');
    expect(notes).toContain('Paydata takes up 1 slot.');
    expect(notes).toContain('Deck full.');
    expect(notes).toContain('Memory stick full.');
    w.stash.paydata.push({ holder: 'h', site: 'test-site', value: 500 });
    const bare = packed({ deck: null, inventory: [], loaded: [], onStick: [], skills: {} });
    expect(programNotes(ctx, w, bare)).toEqual([
      'Paydata takes up 2 slots.',
      'Programs load only onto a deck in use.',
      'Buy a memory stick at a trade post to offload programs in a site.',
    ]);
  });
});

describe('what can be given', () => {
  it('is each thing carried, once, and each program in reach', () => {
    const worn = operator('h').inventory.find((i) => i.kind === 'armor');
    const o = packed({
      inventory: [stick, stick, deck, ...(worn ? [worn] : [])],
      worn: worn?.id ?? null,
    });
    const rows = giveRows(ctx, world(o), o);
    expect(rows[0]).toMatchObject({ line: '2× Memory Stick', label: 'Give item' });
    expect(rows[1]?.text[0]).toContain('The deck will be unloaded.');
    expect(rows[2]?.text[0]).toContain('will take this off.');
    expect(rows.filter((r) => r.gives.kind === 'program')).toHaveLength(o.programs.length);
  });

  it('in a site is only the programs along, a stick’s taking time', () => {
    const w = inside(ctx, [packed({ loaded: ['stun'] })]);
    const o = w.crew[0] as Operator;
    const code = giveRows(ctx, w, o).filter((r) => r.gives.kind === 'program');
    expect(code.map((r) => r.label)).toEqual(['Move program', 'Move program · 15 min']);
  });

  it('goes to anyone else, a program to a deck with room', () => {
    const o = packed();
    const w = world(o, operator('b', { name: 'Bo', deck: null }), {
      ...packed(),
      id: 'c',
      name: 'Cy',
    });
    expect(takers(ctx, w, o, false).map((t) => t.label)).toEqual(['Bo', 'Cy']);
    expect(takers(ctx, w, o, true).map((t) => t.label)).toEqual([
      'Bo · no active deck',
      expect.stringMatching(/^Cy · .+ · 0 free$/),
    ]);
  });
});
