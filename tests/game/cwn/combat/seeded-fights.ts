// Fights of every kind built from a seed, for tests that hold the engine still (seeded-play.ts
// plays them).
import type { Creature, Npc, Operator } from '../../../../src/data/schemas/cwn/index.ts';
import { loadStarterCrew } from '../../../../src/data/cwn.ts';
import { gainXp } from '../../../../src/game/cwn/advance.ts';
import { creatureGroup } from '../../../../src/game/cwn/combat/creatures.ts';
import {
  guardCombatant,
  machineCombatant,
  npcCombatant,
  passengerCombatant,
} from '../../../../src/game/cwn/combat/foes.ts';
import { layGround } from '../../../../src/game/cwn/combat/ground.ts';
import { startBattle } from '../../../../src/game/cwn/combat/round.ts';
import { skirmishBattle } from '../../../../src/game/cwn/combat/skirmish.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { beginCrawlFight } from '../../../../src/game/cwn/crawl/fight.ts';
import { bossFight } from '../../../../src/game/cwn/crawl/ladder.ts';
import type { Crawl } from '../../../../src/game/cwn/crawl/levels.ts';
import { recruitStarterCrew } from '../../../../src/game/cwn/starter-crew.ts';
import {
  roadGangs,
  roadSkirmishBattle,
  roadSkirmishWorld,
} from '../../../../src/game/cwn/wastes/road-skirmish.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { FAST_XP } from '../../../../src/rules/cwn/advancement.ts';
import type { Band } from '../../../../src/rules/cwn/bands.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { cwn, rules } from '../fixture.ts';
import { ctx } from '../wastes/helpers.ts';
import { fighter, knife, nth, weapon } from './helpers.ts';
import { caster, kit } from './spell-helpers.ts';

/** The crew these fights were first played with: Mara's rifle, not the combat rifle she's issued. */
const STARTERS = loadStarterCrew().map(({ issued, ...s }) =>
  issued ? { ...s, freeItem: { kind: 'weapon' as const, id: 'rifle' } } : s,
);
const crews = new Map<string, Operator[]>();
function crew(magic: boolean, level: number): Operator[] {
  const key = `${magic}-${level}`;
  const made =
    crews.get(key) ??
    recruitStarterCrew(cwn, rules, STARTERS, [], magic).roster.map((o) =>
      gainXp(cwn, rules, o, FAST_XP[level - 1] ?? 0, createRng(`${o.id}-${level}`)),
    );
  crews.set(key, made);
  return structuredClone(made);
}

const npc = (id: string) => cwn.npcs.find((n) => n.id === id) as Npc;
const creatures = (id: string, count: number, from = 0): Combatant[] =>
  Array.from({ length: count }, (_, i) =>
    creatureGroup(
      cwn,
      rules,
      ctx.content.creatures.find((c) => c.id === id) as Creature,
      from + i,
      'close',
    ),
  ).flat();

/** Specialists with the gear, arts, and spells the starters lack. */
function specialists(band: Band = 'close'): Combatant[] {
  const strain = () => ({ taken: 0, room: 12 });
  const graced = {
    level: 5,
    pavis: true,
    spiritbane: true,
    rerollRound: null,
    vitality: true,
    blades: [knife({ id: 'blade:sword', name: 'Sword of will', hit: 5 })],
    conjuredRound: null,
    instinct: 3,
    skill: null,
  };
  const burst = { damage: { count: 2, sides: 6, modifier: 0 }, shock: 2, state: 'ready' as const };
  const hale = { hp: 40, maxHp: 40, soak: 5, band };
  const charged = kit(['disrupt', 'combat-precognition', 'bless', 'curse'], {
    dayEffort: 9,
    effort: 9,
  });
  return [
    fighter('grace', {
      ...hale,
      graced,
      strain: strain(),
      weapons: [
        knife({ id: 'unarmed-attack', name: 'Hand of Doom', hit: 4 }),
        knife({ hit: 3, shockBurst: burst, toxin: { damage: 2, shock: 1 } }),
      ],
      reflexes: { uses: 2, move: true, usedRound: null, action: false },
    }),
    caster([], {
      ...hale,
      mage: { ...charged, disrupt: 3 },
      weapons: [knife({ id: 'unarmed-attack', name: 'Fists', hit: 1, nonLethal: true }), weapon()],
    }),
    fighter('gun', {
      ...hale,
      ignoresFirstShock: true,
      strain: strain(),
      weapons: [
        weapon({ burst: true, twoHanded: true, hit: 3, magazine: 20, loaded: 20 }),
        weapon({ heavy: true, hit: 3 }),
        knife({
          heat: {
            mod: 'thermal-charge',
            damage: 1,
            shock: 1,
            toxin: 0,
            fights: 1,
            wait: 0,
            lit: false,
            rest: 60,
          },
        }),
      ],
    }),
  ];
}

const burning = { undead: true, infects: false, fearsFire: true, frenzy: true };

/** A spirit at its summoner's side, hard to hit. */
function spirit(
  id: string,
  summoner: string,
  patch: { side: Combatant['side']; powers?: string[]; aura?: number },
): Combatant {
  return fighter(id, {
    side: patch.side,
    kind: 'spirit',
    band: 'melee',
    hp: 30,
    maxHp: 30,
    meleeAc: 17,
    weapons: [knife({ hit: 4 })],
    spirit: {
      summoner,
      ritual: true,
      hitDice: 3,
      form: 'physical',
      powers: patch.powers ?? [],
      level: 5,
      readyRound: 1,
      uses: {},
      misleadRound: null,
      aura: patch.aura ?? null,
    },
  });
}

const rig = { model: 'truck', fittings: [], weapons: ['rifle', 'hvy-machine-gun'] };

function road(rng: Rng, magic: boolean): Battle {
  const w = roadSkirmishWorld(ctx, crew(magic, 3), rig, rng);
  const gangs = roadGangs(ctx).filter((g) => (g.foes.kind === 'creature') === magic);
  const pick = () => ({ ...nth(gangs, rng.int(0, gangs.length - 1)).foes, count: 1 });
  return roadSkirmishBattle(ctx, w, [pick(), pick()], 'far', rng);
}

function dungeon(rng: Rng, rung: string, magic: boolean): Battle {
  const w = newWastesWorld(ctx, crew(magic, 3), rng, magic);
  const at = { x: 0, y: 0 };
  const fight = bossFight(ctx, rng, 0, { kind: 'boss', at, rung });
  w.crawl = { site: 'chop-shop', level: 0, at, facing: 'n', fight } as unknown as Crawl;
  return beginCrawlFight(ctx, w, rng);
}

const footFight = (rng: Rng) =>
  skirmishBattle(
    cwn,
    rules,
    crew(false, 1),
    [
      { npc: 'gang-member', count: 3 },
      { npc: 'vicious-guard-dog', count: 1 },
      { npc: 'veteran-gang-gunman', count: 1 },
    ],
    'far',
    rng,
  );

const hiredFight = (rng: Rng) =>
  startBattle(
    rng,
    [
      ...specialists(),
      guardCombatant(
        cwn,
        npc('veteran-gang-gunman'),
        { id: 'guard', name: 'Guard', hp: 15, strain: 0, dayUses: {} },
        'close',
      ),
      passengerCombatant(cwn, npc('gang-member'), { id: 'rider', name: 'Rider', hp: 5 }, 'close'),
      ...ctx.content.machines.map((m, i) => machineCombatant(cwn, rules.drones, m, i, 'close')),
      npcCombatant(cwn, npc('response-team-commander-or-swat-captain'), 1, 'far'),
    ],
    undefined,
    undefined,
    { waves: [{ round: 3, combatants: [npcCombatant(cwn, npc('gang-member'), 9, 'close')] }] },
  );

const magicFight = (rng: Rng) =>
  skirmishBattle(cwn, rules, crew(true, 3), [{ npc: 'gang-member', count: 5 }], 'close', rng);

/** A fight as it was before any had ground: cover is wherever someone takes it. */
function bare(b: Battle): Battle {
  delete b.ground;
  return b;
}

/** One battle of each kind of fight, by name. */
export const KINDS: Record<string, (rng: Rng) => Battle> = {
  foot: (rng) => bare(footFight(rng)),
  hired: hiredFight,
  road: (rng) => road(rng, false),
  'magic road': (rng) => road(rng, true),
  dungeon: (rng) => bare(dungeon(rng, 'razor', false)),
  'deeper dungeon': (rng) => bare(dungeon(rng, 'dogfather', true)),
  magic: (rng) => bare(magicFight(rng)),
  undead: (rng) =>
    startBattle(rng, [
      ...specialists('melee'),
      ...creatures('cannibal-zombie', 3),
      ...creatures('rage-zombie', 2),
      ...creatures('trioxin-corpse', 1),
      ...creatures('zombie-dog', 1).map((c): Combatant => ({ ...c, zombie: burning })),
    ]),
  spirits: (rng) =>
    startBattle(rng, [
      ...specialists('melee'),
      spirit('shield', 'm', { side: 'party', powers: ['myrmidons-shield'] }),
      ...[
        ...creatures('spirit-caller', 2),
        ...creatures('petty-mage', 1),
        ...creatures('graced-duelist', 1),
        ...creatures('tribal-shaman', 1),
        spirit('wisp', 'spirit-caller-0', { side: 'enemy', aura: 5 }),
      ].map((c): Combatant => ({ ...c, band: 'melee' })),
    ]),
  'foot on ground': footFight,
  'hired on ground': (rng) => layGround(hiredFight(rng), rng, rules, 'wastes'),
  'dungeon on ground': (rng) => dungeon(rng, 'razor', false),
  'magic on ground': magicFight,
};
