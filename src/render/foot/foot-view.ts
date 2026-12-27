// Everyone in a Chrome fight on foot as the scene shows them: a plate each with a name, hit points,
// and what has become of them, and the part of the layout they take (foot-scene.ts). Pure.
import type { ChromeFigures } from '../../data/schemas/cwn/index.ts';
import type { Battle, Combatant, Side } from '../../game/cwn/combat/types.ts';
import { nameParts } from '../chip-name.ts';
import { chipOf } from '../cwn-field.ts';
import type { OperatorLook } from '../pixel/operator.ts';
import type { Plan } from '../../game/cwn/combat/foe-plans.ts';
import { spotOf } from '../../game/cwn/combat/spots.ts';
import type { Shown } from './beats.ts';
import { coverMark, type CoverMark } from './foot-cover.ts';
import { crewMarks, foeChips, type FoeChip, type TeamMark } from './foot-marks.ts';
import { planMarks, roleWords, type PlanMark } from './foot-plans.ts';
import { figureFor, operatorFigure, type FootFigure } from './foot-figure.ts';
import type { Stander } from './foot-cells.ts';

export interface FootFighter {
  id: string;
  name: string;
  /** Fits a plate: "Mara", "Roach", "Gang Member 12". */
  short: string;
  side: Side;
  hp: number;
  maxHp: number;
  /** Hit points left, 0 to 1. */
  health: number;
  /** One word for what became of them, such as "dying"; empty while they fight. */
  fate: string;
  cover: CoverMark | null;
  defending: boolean;
  /** What a foe means to do, if it has shown it. */
  plan: PlanMark | null;
  /** The team moves one of the crew is in, and what the crew have in force on a foe. */
  team: TeamMark[];
  chips: FoeChip[];
  /** A foe's role on foot, in words, and whether the rest look to it. */
  role: string;
  leads: boolean;
  /** Everything in one line, for a tooltip and screen readers. */
  detail: string;
  /** Can't move, until the end of their next turn. */
  pinned: boolean;
  /** What the picked one's card adds: Soak, loaded guns, and the like. */
  notes: string[];
  figure: FootFigure;
  stander: Stander;
}

/** How far down its box the top of someone lying on their side is. */
const LYING = 24;

const FATE: Record<Combatant['status'], string> = {
  up: '',
  mortal: 'dying',
  stable: 'stable',
  down: 'out cold',
  dead: 'dead',
  destroyed: 'wrecked',
  fled: 'fled',
  disabled: 'offline',
};

/** An operator by their first name, unless another of the crew has it, and a drone without its owner. */
export function shortName(b: Battle, c: Combatant): string {
  if (c.kind !== 'operator') return c.name.slice(nameParts(c.name).owner.length);
  const first = (name: string) => name.split(' ')[0] as string;
  const same = b.combatants.filter((x) => x.kind === 'operator' && first(x.name) === first(c.name));
  return same.length > 1 ? c.name : first(c.name);
}

export interface FootCast {
  figures: ChromeFigures;
  /** SRD stat blocks, for the groups foes are drawn by. */
  npcs: readonly { id: string; group: string }[];
  /** The crew's portraits, by operator. */
  looks: ReadonlyMap<string, OperatorLook>;
}

export interface Focus {
  actor: string | null;
  target: string | null;
  /** The weapon each operator has in hand, by index. */
  hands: Readonly<Record<string, number>>;
  /** Those with numbers from the last step to show. */
  recent: ReadonlyMap<string, unknown>;
}

function figureOf(cast: FootCast, c: Combatant, hand: number): FootFigure {
  const look = cast.looks.get(c.id);
  if (c.kind === 'operator' && look) return operatorFigure(cast.figures, c, look, c.weapons[hand]);
  const group = cast.npcs.find((n) => n.id === c.look?.id)?.group;
  return figureFor(cast.figures, c, group);
}

/** Everyone in the fight, or everyone as they were at a moment of a replay. */
export const asShown = (b: Battle, shown?: ReadonlyMap<string, Shown>): Combatant[] =>
  !shown
    ? b.combatants
    : b.combatants.flatMap((c) => {
        const then = shown.get(c.id);
        if (!then) return [];
        const { spot, team, markedBy, pinned, ...rest } = then;
        const now: Combatant = { ...c, ...rest };
        if (team) now.team = team;
        else delete now.team;
        if (markedBy === undefined) delete now.markedBy;
        else now.markedBy = markedBy;
        if (pinned) now.pinned = pinned;
        else delete now.pinned;
        // The blow that fells someone leaves their cover free.
        if (spot === undefined || now.status !== 'up') delete now.spot;
        else now.spot = spot;
        return [now];
      });

/** Everyone on foot, crew first; `shown` has them as they were at a moment of a replay. */
export function footFighters(
  b: Battle,
  cast: FootCast,
  focus: Focus,
  shown?: ReadonlyMap<string, Shown>,
  plans: ReadonlyMap<string, Plan> = new Map(),
): FootFighter[] {
  const spots = b.ground?.spots ?? [];
  const everyone = asShown(b, shown);
  const marks = planMarks(plans, everyone, (c) => shortName(b, c));
  const victim = marks.get(focus.target ?? '')?.target;
  const then = { ...b, combatants: everyone };
  const all = everyone.map((c): FootFighter => {
    const team = c.side === 'party' ? crewMarks(then, c, (x) => shortName(b, x)) : [];
    const chips = c.side === 'enemy' ? foeChips(then, c) : [];
    const plan = marks.get(c.id) ?? null;
    const role = roleWords(b, c);
    const spot = spotOf(b, c);
    const chip = chipOf(b, c, []);
    const figure = figureOf(cast, c, focus.hands[c.id] ?? 0);
    const lying = figure.pose === 'fallen' && figure.upright;
    return {
      id: c.id,
      name: c.name,
      short: shortName(b, c),
      side: c.side,
      hp: chip.hp,
      maxHp: chip.maxHp,
      health: chip.health,
      fate: FATE[c.status],
      cover: chip.out ? null : coverMark(b, c),
      defending: c.totalDefense && !chip.out,
      ...{ plan, team, chips, role, leads: role.startsWith('Leader') },
      detail: [
        chip.detail,
        ...(c.totalDefense && !chip.out ? ['total defense'] : []),
        ...(role ? [role.toLowerCase()] : []),
        ...(plan ? [plan.words] : []),
        ...[...team, ...chips].map((m) => m.words),
      ].join(' · '),
      pinned: c.pinned !== undefined,
      notes: chip.tags.filter((t) => t !== 'cover'),
      figure,
      stander: {
        id: c.id,
        side: c.side,
        // Only a road fight has anyone at extreme range.
        band: c.band === 'extreme' ? 'far' : c.band,
        out: chip.out,
        recent: focus.recent.has(c.id),
        tagged: team.length > 0,
        pinned: [focus.actor, focus.target, victim].includes(c.id),
        size: lying ? 1 : figure.size,
        top: lying ? LYING : figure.top,
        behind:
          spot && !chip.out
            ? { spot: spot.id, art: spot.art, order: spots.indexOf(spot) }
            : undefined,
      },
    };
  });
  return [...all.filter((f) => f.side === 'party'), ...all.filter((f) => f.side === 'enemy')];
}
