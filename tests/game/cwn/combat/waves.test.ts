import { describe, expect, it } from 'vitest';
import { act } from '../../../../src/game/cwn/combat/actions.ts';
import { advance, autoResolve, settle, toPartyTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { answerRoadExit, roadExit } from '../../../../src/game/cwn/combat/driving.ts';
import { checkMorale } from '../../../../src/game/cwn/combat/morale.ts';
import { checkWinner, endTurn, startBattle } from '../../../../src/game/cwn/combat/round.ts';
import type { Battle, Combatant, Side } from '../../../../src/game/cwn/combat/types.ts';
import type { BattlePlan } from '../../../../src/game/cwn/combat/waves.ts';
import { commandsFor } from '../../../../src/render/cwn-commands.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { fighter, foe, knife, weapon } from './helpers.ts';

const idle = (id: string, patch: Partial<Combatant> = {}) => foe(id, { weapons: [], ...patch });
const ids = (b: Battle) => b.combatants.map((c) => c.id);
const up = (b: Battle, id: string) => b.combatants.find((c) => c.id === id)?.status;
const lines = (b: Battle, text: string) => b.log.filter((l) => l.includes(text)).length;

/** A fight begun with a plan: the crew wins initiative unless told otherwise. */
const begin = (
  fighters: Combatant[],
  plan: BattlePlan,
  surprised?: Side,
  faces: [number, number] = [8, 1],
) => startBattle(scriptedRng(faces), fighters, undefined, surprised, plan);

/** Ends turns until the battle's round passes `round`. */
const throughRound = (b: Battle, round: number) => {
  while (!b.winner && b.round <= round) endTurn(b);
};

describe('waves of reinforcements', () => {
  it('join at the start of their round, logged, on initiative already rolled', () => {
    const rng = scriptedRng([1, 8]);
    const wave = [idle('w1'), idle('w2')];
    const b = startBattle(rng, [fighter('a'), idle('t')], undefined, undefined, {
      waves: [{ round: 2, combatants: wave }],
    });
    expect([rng.remaining(), b.first]).toEqual([0, 'enemy']);
    endTurn(b);
    expect([b.round, ids(b)]).toEqual([1, ['a', 't']]);
    endTurn(b);
    expect([b.round, b.turn, ids(b)]).toEqual([2, 'enemy', ['a', 't', 'w1', 'w2']]);
    expect(b.log.at(-1)).toBe('Reinforcements arrive: w1, w2.');
    throughRound(b, 5);
    expect([ids(b).length, lines(b, 'Reinforcements')]).toEqual([4, 1]);
  });

  it.each<[string, Side | undefined, [number, number]]>([
    ['no free round, the crew first', undefined, [8, 1]],
    ['no free round, the foes first', undefined, [1, 8]],
    ['the foes caught out, the crew first', 'enemy', [8, 1]],
    ['the foes caught out, then first', 'enemy', [1, 8]],
    ['the crew caught out, the crew first', 'party', [8, 1]],
    ['the crew caught out, the foes first', 'party', [1, 8]],
  ])('come once each, in their rounds: %s', (_, surprised, faces) => {
    const waves = [1, 2, 3, 5].map((round) => ({ round, combatants: [idle(`w${round}`)] }));
    const b = begin([fighter('a')], { waves }, surprised, faces);
    const seen: Record<number, string[]> = {};
    while (b.round < 7) {
      seen[b.round] = ids(b).slice(1);
      endTurn(b);
    }
    const [one, two, three] = [['w1'], ['w1', 'w2'], ['w1', 'w2', 'w3']];
    const all = [...three, 'w5'];
    expect(seen).toEqual({ 1: one, 2: two, 3: three, 4: three, 5: all, 6: all });
  });

  it('that open the fight are its first foes, and an empty wave holds nothing up', () => {
    const b = begin([fighter('a')], {
      waves: [
        { round: 1, combatants: [idle('t', { status: 'fled' })] },
        { round: 3, combatants: [] },
      ],
    });
    expect([lines(b, 'Reinforcements'), b.waves]).toEqual([0, undefined]);
    checkWinner(b);
    expect(b.winner).toBe('party');
  });

  it('keep the fight going while no foe is up, and the crew can wait for them', () => {
    const a = fighter('a', { weapons: [weapon({ loaded: 2 }), knife()] });
    const t = idle('t', { status: 'dead' });
    const b = begin([a, t], { waves: [{ round: 4, combatants: [idle('w')] }] });
    settle(b, scriptedRng([1, 1]));
    settle(b, scriptedRng([]));
    expect([b.winner, lines(b, 'more are on the way')]).toEqual([null, 1]);
    const open = commandsFor(b, a, undefined).filter((c) => c.why === null);
    expect(open.map((c) => c.label)).toContain('Reload Heavy Pistol');
    for (const round of [2, 3, 4]) {
      expect(act(b, scriptedRng([]), { kind: 'total-defense', actor: 'a' })).toBeNull();
      advance(b, scriptedRng([]));
      expect([b.round, b.turn, b.winner]).toEqual([round, 'party', null]);
    }
    expect([ids(b), lines(b, 'more are on the way')]).toEqual([['a', 't', 'w'], 1]);
    expect(b.waves).toEqual([]);
    b.combatants[2] = idle('w', { status: 'fled' });
    checkWinner(b);
    expect(b.winner).toBe('party');
  });

  it('say so again each time the field clears', () => {
    const b = begin([fighter('a'), idle('t', { status: 'fled' })], {
      waves: [2, 4].map((round) => ({ round, combatants: [idle(`w${round}`)] })),
    });
    checkWinner(b);
    throughRound(b, 1);
    Object.assign(b.combatants[2] as Combatant, { status: 'fled' });
    checkWinner(b);
    expect(lines(b, 'more are on the way')).toBe(2);
  });

  it('hold an auto-resolved crew and its spirits in place between waves', () => {
    const a = fighter('a', { hp: 90, weapons: [knife({ hit: 30 })] });
    const ghost = fighter('s', {
      kind: 'spirit',
      weapons: [knife()],
      spirit: {
        summoner: 'a',
        ritual: true,
        hitDice: 1,
        form: 'physical',
        powers: [],
        level: 1,
        readyRound: 1,
        uses: {},
        misleadRound: null,
        aura: null,
      },
    });
    const b = begin([a, ghost], {
      waves: [{ round: 3, combatants: [foe('w', { hp: 1, weapons: [knife()] })] }],
    });
    autoResolve(b, scriptedRng([]), 1);
    expect([b.round, a.band, ghost.band]).toEqual([2, 'close', 'close']);
    autoResolve(b, createRng('wave'));
    expect([b.winner, up(b, 'w')]).toEqual(['party', 'dead']);
  });

  it('leave an auto-resolved crew closing on the foes already here', () => {
    const a = fighter('a', { band: 'far', weapons: [knife({ hit: -30 })] });
    const b = begin([a, idle('t', { band: 'far' })], {
      waves: [{ round: 9, combatants: [idle('w')] }],
    });
    autoResolve(b, scriptedRng([]), 1);
    expect(a.band).toBe('melee');
  });

  it('don’t save a crew already beaten', () => {
    const b = begin([fighter('a', { status: 'mortal', mortalRounds: 5 })], {
      waves: [{ round: 2, combatants: [idle('w')] }],
    });
    throughRound(b, 1);
    expect([b.winner, ids(b)]).toEqual(['enemy', ['a']]);
  });

  it('on wheels make a road fight of it again, with its own offer to leave', () => {
    const rig = fighter('rig', { kind: 'vehicle' });
    const driver = fighter('a', { aboard: 'rig', driving: true });
    const wreck = foe('ride', { kind: 'vehicle', morale: null, status: 'destroyed' });
    const truck = foe('truck', { kind: 'vehicle', morale: null });
    const b = begin([rig, driver, wreck, idle('t')], {
      waves: [{ round: 2, combatants: [truck, idle('w', { aboard: 'truck' })] }],
    });
    expect(roadExit(b)).toBe(rig);
    answerRoadExit(b, false);
    throughRound(b, 1);
    expect([b.round, roadExit(b)]).toEqual([2, undefined]);
    // The battle holds its own copy of each wave's combatants.
    expect(b.combatants.find((c) => c.id === 'truck')).not.toBe(truck);
    (b.combatants.find((c) => c.id === 'truck') as typeof truck).status = 'destroyed';
    expect(roadExit(b)).toBe(rig);
  });
});

describe('reading a plan', () => {
  it('copies each wave, so one plan can begin two fights', () => {
    const plan: BattlePlan = { waves: [{ round: 1, combatants: [idle('w')] }] };
    const one = begin([fighter('a')], plan);
    const two = begin([fighter('a')], plan);
    expect(one.combatants[1]).not.toBe(two.combatants[1]);
    expect(plan.waves?.[0]?.combatants[0]?.status).toBe('up');
  });

  it('refuses a combatant in the fight twice', () => {
    expect(() =>
      begin([fighter('a'), idle('w')], { waves: [{ round: 2, combatants: [idle('w')] }] }),
    ).toThrow('combatant w is in the fight twice');
    expect(() =>
      begin([fighter('a')], {
        waves: [
          { round: 1, combatants: [idle('w')] },
          { round: 3, combatants: [idle('w')] },
        ],
      }),
    ).toThrow('combatant w is in the fight twice');
  });
});

describe('Morale by wave (CWN 5.2.1)', () => {
  it('gives each wave its own first death and half down', () => {
    const b = begin([fighter('a'), foe('t1'), foe('t2'), foe('t3')], {
      waves: [{ round: 2, combatants: [foe('w1'), foe('w2'), foe('w3')] }],
    });
    const kill = (id: string) => {
      (b.combatants.find((c) => c.id === id) as Combatant).status = 'dead';
    };
    kill('t1');
    checkMorale(b, scriptedRng([1, 1]));
    expect(b.log.at(-1)).toBe('The foes check their morale (2).');
    throughRound(b, 1);
    // The newcomers haven't seen the first blood, and the opening foes have checked for it.
    checkMorale(b, scriptedRng([]));
    kill('w1');
    checkMorale(b, scriptedRng([1, 2]));
    expect(b.log.at(-1)).toBe('The reinforcements check their morale (3).');
    kill('t2');
    checkMorale(b, scriptedRng([6, 6]));
    expect([up(b, 't3'), up(b, 'w2'), up(b, 'w3')]).toEqual(['fled', 'up', 'up']);
    kill('w2');
    checkMorale(b, scriptedRng([4, 4]));
    expect(up(b, 'w3')).toBe('fled');
    checkMorale(b, scriptedRng([]));
  });
});

describe('a runner with a vehicle', () => {
  const runner = { id: 'r', round: 2, vehicle: 'Truck' };
  const run = (patch: Partial<Combatant>, surprised?: Side) => {
    const b = begin([fighter('a'), idle('r', patch), idle('t')], { runner }, surprised);
    throughRound(b, 1);
    expect(b.runner?.away).toBe(false);
    throughRound(b, 2);
    return b;
  };

  it.each([undefined, 'party', 'enemy'] as const)(
    'drives off at the end of their round (caught unaware: %s)',
    (surprised) => {
      const b = run({}, surprised);
      expect([b.runner?.away, up(b, 'r'), b.round, b.winner]).toEqual([true, 'fled', 3, null]);
      expect(b.log).toContain('r drives off in the Truck.');
    },
  );

  it.each(['dead', 'down', 'fled', 'disabled'] as const)('stays if %s', (status) => {
    const b = run({ status });
    expect([b.runner?.away, up(b, 'r')]).toEqual([false, status]);
    expect(lines(b, 'Truck')).toBe(0);
  });

  it.each(['skipTurn', 'snared'] as const)('stays if held (%s), and doesn’t try again', (held) => {
    const b = begin([fighter('a'), idle('r'), idle('t')], { runner });
    throughRound(b, 1);
    const r = b.combatants[1] as Combatant;
    endTurn(b);
    r.spell[held] = true;
    endTurn(b);
    expect([b.runner?.away, r.status]).toEqual([false, 'up']);
    expect(lines(b, 'r can’t get to the Truck.')).toBe(1);
    r.spell[held] = false;
    throughRound(b, 4);
    expect([b.runner?.away, r.status]).toEqual([false, 'up']);
  });

  it('never is a ladder boss (Sam’s call, Boss ladder), or a foe not here yet', () => {
    const b = run({ boss: true });
    expect([b.runner?.away, up(b, 'r')]).toEqual([false, 'up']);
    expect(b.log).toContain('r won’t run, and fights on.');
    const late = begin([fighter('a'), idle('t')], {
      runner,
      waves: [{ round: 3, combatants: [idle('r')] }],
    });
    throughRound(late, 3);
    expect([late.runner?.away, up(late, 'r')]).toEqual([false, 'up']);
  });

  it('doesn’t shake those left behind', () => {
    const b = begin([fighter('a'), foe('r'), foe('t1'), foe('t2', { status: 'down' })], {
      runner: { ...runner, round: 1 },
    });
    throughRound(b, 1);
    expect(b.runner?.away).toBe(true);
    // One of three is down; the runner still counts in the group, and not as lost.
    checkMorale(b, scriptedRng([]));
    (b.combatants[2] as Combatant).status = 'down';
    checkMorale(b, scriptedRng([2, 2]));
    expect(b.log.at(-1)).toBe('The foes check their morale (4).');
  });

  it('who is the last foe leaves the crew the field', () => {
    const b = begin([fighter('a'), idle('r')], { runner: { ...runner, round: 1 } });
    throughRound(b, 1);
    expect([b.winner, b.runner?.away]).toEqual(['party', true]);
    expect(b.log.slice(-2)).toEqual(['r drives off in the Truck.', 'The foes are beaten.']);
  });

  it('who is the last foe up still leaves the waves to come', () => {
    const b = begin([fighter('a'), idle('r')], {
      runner: { ...runner, round: 1 },
      waves: [{ round: 3, combatants: [idle('w')] }],
    });
    toPartyTurn(b, scriptedRng([]));
    throughRound(b, 2);
    expect([b.winner, b.runner?.away, up(b, 'w')]).toEqual([null, true, 'up']);
  });
});
