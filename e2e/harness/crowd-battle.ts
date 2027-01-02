import fizzwick from '../../tools/sim/parties/starter/fizzwick.json';
import grukk from '../../tools/sim/parties/starter/grukk.json';
import lirael from '../../tools/sim/parties/starter/lirael.json';
import snag from '../../tools/sim/parties/starter/snag.json';
import { importCharacter } from '../../src/game/character/io.ts';
import { createBattle } from '../../src/game/combat/battle.ts';
import type { Battle } from '../../src/game/combat/types.ts';
import { createRng } from '../../src/rules/rng.ts';
import { data } from '../../src/ui/builder/data.ts';

function character(file: object, name: string) {
  const entry = importCharacter(JSON.stringify(file), data);
  if (!entry.ok) throw new Error(entry.errors.join('; '));
  return { ...entry.character, name };
}

const FOES = ['thug-or-militia', 'veteran-soldier', 'barbarian-fighter'] as const;
const PARTY = [
  ['Fizzwick', fizzwick],
  ['Snag', snag],
  ['Grukk', grukk],
  ['Lirael', lirael],
  ['Hroswitha', grukk],
  ['Marsan', snag],
] as const;
const npc = { hp: 6, maxHp: 6, noncombatant: false };

/** Every spell and art there is, with scrolls, a staff, and draughts in hand. */
function learn(b: Battle, id: string) {
  const c = b.combatants.find((x) => x.id === id);
  if (!c?.caster || !c.character) throw new Error(`${id} casts nothing`);
  const magic = (source: string) =>
    data.content.combatMagic.filter((m) => m.source === source).map((m) => m.id);
  const spells = magic('spell');
  Object.assign(c.caster, { level: 10, effortMax: 30, spellsLeft: 9, prepared: spells });
  Object.assign(c.caster, { known: spells, arts: magic('art'), canCast: true });
  const held = { location: 'readied', quantity: 1, casterLevel: 5 } as const;
  c.character.inventory.push(
    { ...held, id: 'scroll', spell: 'the-coruscating-coffin' },
    { ...held, id: 'scroll', spell: 'the-wind-of-the-final-repose' },
    { ...held, id: 'arcane-staff', spells: spells.slice(0, 3), charges: 9 },
    { id: 'healing-draught', location: 'readied', quantity: 2 },
  );
}

/**
 * Six of the party, five of them mounted, with a hireling and a beast, against three rows of
 * eight; the first to act has every spell and art. It is round 12, and everyone has yet to act.
 */
export function crowd(): Battle {
  const b = createBattle({
    data,
    rng: createRng('crowd'),
    party: PARTY.map(([name, file], i) => ({
      character: character(file, name),
      row: Math.floor(i / 4),
      column: i % 4,
    })),
    mounts: [0, 1, 2, 3, 4].map((rider) => ({
      monster: 'war-boar',
      name: `Bristle ${rider + 1}`,
      rider,
      hp: 12,
      maxHp: 16,
    })),
    npcs: [
      { ...npc, monster: 'thug-or-militia', name: 'Rook', row: 1, column: 2 },
      { ...npc, monster: 'dire-wolf', name: 'Ash', row: 1, column: 3 },
    ],
    enemies: FOES.map((foe) => Array<string>(8).fill(foe)),
    log: true,
  });
  b.round = 12;
  b.queue = b.combatants.map((c) => c.id);
  learn(b, 'pc-0');
  return b;
}

/** An ordinary fight: four of the party on foot against two rows of two. `first` acts first. */
export function ordinary(first = 'pc-1'): Battle {
  const b = createBattle({
    data,
    rng: createRng('ordinary'),
    party: PARTY.slice(0, 4).map(([name, file], i) => ({
      character: character(file, name),
      row: Math.floor(i / 2),
      column: i % 2,
    })),
    enemies: FOES.slice(0, 2).map((foe) => Array<string>(2).fill(foe)),
    log: true,
  });
  b.round = 1;
  b.queue = [first, ...b.combatants.map((c) => c.id).filter((id) => id !== first)];
  return b;
}

/** One blow from won, and one that can't miss: Snag against the last foe. */
export function last(): Battle {
  const b = ordinary();
  for (const c of b.combatants) {
    if (c.id === 'foe-0-0') Object.assign(c, { hp: 1, ac: -20 });
    else if (c.side === 'enemy') Object.assign(c, { hp: 0, status: 'dead' });
  }
  b.queue = b.queue.filter((id) => !id.startsWith('foe') || id === 'foe-0-0');
  return b;
}

/** The first to act is mist, with one thing they can do. */
export function misted(): Battle {
  const b = ordinary();
  for (const c of b.combatants) if (c.id === 'pc-1') c.misted = true;
  return b;
}

/** A won fight with four to save, or with no one dying and five hurt. */
export function won(dying: boolean): Battle {
  const b = crowd();
  learn(b, 'pc-0');
  for (const c of b.combatants) {
    if (c.side === 'enemy') Object.assign(c, { status: 'dead', hp: 0 });
    else if (['pc-1', 'pc-2', 'pc-4', 'pc-5'].includes(c.id))
      Object.assign(c, dying ? { status: 'dying', hp: 0, fellRound: 10 } : { hp: 1, maxHp: 60 });
  }
  b.outcome = 'party';
  return b;
}
