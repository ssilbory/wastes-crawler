// Pending encounters in the first-person view (docs/presentation-plan.md, V10a).
import { allMonsters } from '../data/monsters.ts';
import type { GameData } from '../game/character/context.ts';
import type { LadderRung, WastesEncounter } from '../data/schemas/cwn/index.ts';
import { fightGroups, type Here } from '../game/cwn/crawl/levels.ts';
import { findRung } from '../game/cwn/wastes/setting.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { VIEW_WIDTH } from './dungeon-geometry.ts';
import { facesMiddle, lightFrom, type Relief } from './figure-draw.ts';
import { monsterFigureOf, type FigureView } from './figure-view.ts';
import { GOLEMS } from './golem-art.ts';

interface Foe {
  figure: FigureView;
  portrait: string | undefined;
  motion: 'breathe' | 'hover' | 'still';
}

export interface PortraitFigure extends Foe {
  campaign: 'fantasy' | 'chrome';
  key: string;
  x: number;
  y: number;
  size: number;
  depth: number;
  light: Relief;
  mirror: boolean;
}

/** The most figures one row shows; a crowd stands behind its first few. */
export const ROW_SHOWN = 5;

const LEADER_SIZE = 132;
const ROWS = [
  { size: LEADER_SIZE, feet: 201, width: 304 },
  { size: 89, feet: 155, width: 230 },
  { size: 63, feet: 133, width: 172 },
];

/** Reserve the leader's width and divide the remaining space between its escorts. */
function flank(count: number, index: number) {
  const left = Math.ceil(count / 2);
  const slots = index < left ? left : count - left;
  const fromEdge = index < left ? index : count - index - 1;
  const pitch = (VIEW_WIDTH - LEADER_SIZE) / 2 / slots;
  const distance = (fromEdge + 0.5) * pitch;
  return { cx: index < left ? distance : VIEW_WIDTH - distance, pitch };
}

/** Back to front, with room between shoulders and a slight stagger at the feet. */
function formation(rows: Foe[][], campaign: 'fantasy' | 'chrome', led = false): PortraitFigure[] {
  let gap = 0;
  let maxSize = Infinity;
  return rows
    .flatMap((row, r) => {
      const { size, feet, width } = ROWS[r] as (typeof ROWS)[number];
      const pitch = Math.min(size * (r === 0 ? 0.84 : 1.13), width / row.length);
      const sideLimit = Math.min(size, pitch * 1.19, maxSize);
      maxSize = sideLimit * 0.75;
      // In an odd rank, the middle figure hides a lone foe directly behind it.
      const shift = row.length === 1 ? gap : 0;
      const direction = r === 0 ? -1 : 1;
      gap =
        row.length === 1
          ? direction * 68
          : campaign === 'fantasy' && row.length % 2 === 1
            ? (direction * pitch) / 2
            : 0;
      return row.map((foe, i) => {
        const offset = i - (row.length - 1) / 2;
        const escort = led && r > 0 ? flank(row.length, i) : null;
        const cx = escort?.cx ?? VIEW_WIDTH / 2 + shift + offset * pitch;
        const scale = 1 - Math.abs(offset) * 0.05;
        const side = Math.round(Math.min(sideLimit, escort?.pitch ?? size) * scale);
        const baseline = led && rows.length === 3 && r === 1 ? 186 : feet;
        return {
          ...foe,
          campaign,
          key: `${r}-${i}`,
          x: cx - side / 2,
          y: Math.round(baseline - Math.abs(offset) * 5) - side,
          size: side,
          depth: r + 2,
          light: lightFrom(cx),
          mirror: facesMiddle(cx),
        };
      });
    })
    .reverse();
}

/** Candidates for the road card in encounter order, trying each image only once. */
export function overlandPortraits(data: GameData, enemies: readonly string[][]): string[] {
  const monsters = allMonsters(data.srd, data.content);
  const ids = new Set<string>();
  for (const enemy of enemies.flat()) {
    const id = monsters.find((m) => m.id === enemy)?.portrait;
    if (id) ids.add(id);
  }
  return [...ids];
}

export function encounterPortrait(data: GameData, enemies: readonly string[][]): PortraitFigure[] {
  const monsters = allMonsters(data.srd, data.content);
  return formation(
    enemies.slice(0, ROWS.length).map((row) =>
      row.slice(0, ROW_SHOWN).map((id) => {
        const figure = monsterFigureOf(data, id);
        return {
          figure,
          portrait: monsters.find((m) => m.id === id)?.portrait,
          motion:
            figure.shape === 'automaton' || Object.hasOwn(GOLEMS, figure.shape)
              ? 'still'
              : 'breathe',
        };
      }),
    ),
    'fantasy',
  );
}

const fallback = { npc: 'soldier', creature: 'beast', machine: 'automaton' } as const;

/** How one kind of crawl foe looks. */
function crawlFoe(ctx: WastesContext, { id, kind }: Pick<WastesEncounter, 'id' | 'kind'>): Foe {
  const machine = kind === 'machine' ? ctx.content.machines.find((m) => m.id === id) : undefined;
  const creature = kind === 'creature' ? ctx.content.creatures.find((c) => c.id === id) : undefined;
  const flies = machine && ctx.data.drones.find((d) => d.id === machine.drone)?.move.mode === 'fly';
  return {
    figure: {
      kind: 'monster',
      shape: ctx.crawl.figures[kind][id] ?? fallback[kind],
      large: false,
    },
    portrait: machine?.portrait ?? creature?.portrait,
    motion: flies ? 'hover' : machine ? 'still' : 'breathe',
  };
}

function leaderFoe(ctx: WastesContext, { boss, figure }: LadderRung): Foe {
  const creature = boss && 'creature' in boss ? boss.creature : null;
  return {
    figure: { kind: 'monster', shape: figure, large: true },
    portrait: ctx.content.creatures.find((c) => c.id === creature)?.portrait,
    motion: 'still',
  };
}

/** Only show foes after the crawl has revealed them and resolved the group size. */
export function crawlPortrait(ctx: WastesContext, fight: Here['crawl']['fight']): PortraitFigure[] {
  if (!fight?.foes) return [];
  const leader = findRung(ctx, fight.rung);
  const rows: Foe[][] = leader ? [[leaderFoe(ctx, leader)]] : [];
  for (const { foes, count } of fightGroups(fight))
    for (let left = count; left > 0 && rows.length < ROWS.length; left -= ROW_SHOWN)
      rows.push(Array<Foe>(Math.min(ROW_SHOWN, left)).fill(crawlFoe(ctx, foes)));
  return formation(rows, 'chrome', !!leader);
}
