// Everyone in a Chrome fight on foot as the scene shows them: a plate each with a name, hit points,
// and what has become of them, and the part of the layout they take (foot-scene.ts). Pure.
import type { ChromeFigures } from '../../data/schemas/cwn/index.ts';
import type { Battle, Combatant, Side } from '../../game/cwn/combat/types.ts';
import { nameParts } from '../chip-name.ts';
import { chipOf } from '../cwn-field.ts';
import type { OperatorLook } from '../pixel/operator.ts';
import type { Shown } from './beats.ts';
import { figureFor, operatorFigure, type FootFigure } from './foot-figure.ts';
import type { Stander } from './foot-scene.ts';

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
  cover: boolean;
  defending: boolean;
  /** Everything in one line, for a tooltip and screen readers. */
  detail: string;
  /** What the picked one's card adds: range, cover, Soak, and loaded guns. */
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

/** Everyone on foot, crew first; `shown` has them as they were at a moment of a replay. */
export function footFighters(
  b: Battle,
  cast: FootCast,
  focus: Focus,
  shown?: ReadonlyMap<string, Shown>,
): FootFighter[] {
  const there = shown ? b.combatants.filter((c) => shown.has(c.id)) : b.combatants;
  const all = there.map((c): FootFighter => {
    const now: Combatant = { ...c, ...shown?.get(c.id) };
    const chip = chipOf(b, now, []);
    const figure = figureOf(cast, now, focus.hands[c.id] ?? 0);
    const lying = figure.pose === 'fallen' && figure.upright;
    return {
      id: c.id,
      name: c.name,
      short: shortName(b, c),
      side: c.side,
      hp: chip.hp,
      maxHp: chip.maxHp,
      health: chip.health,
      fate: FATE[now.status],
      cover: now.cover && !chip.out,
      defending: now.totalDefense && !chip.out,
      detail: [chip.detail, ...(now.totalDefense && !chip.out ? ['total defense'] : [])].join(
        ' · ',
      ),
      notes: chip.tags,
      figure,
      stander: {
        id: c.id,
        side: c.side,
        // Only a road fight has anyone at extreme range.
        band: now.band === 'extreme' ? 'far' : now.band,
        out: chip.out,
        recent: focus.recent.has(c.id),
        pinned: c.id === focus.actor || c.id === focus.target,
        size: lying ? 1 : figure.size,
        top: lying ? LYING : figure.top,
      },
    };
  });
  return [...all.filter((f) => f.side === 'party'), ...all.filter((f) => f.side === 'enemy')];
}
