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

const ROWS = [
  { size: 132, feet: 201, width: 304 },
  { size: 89, feet: 155, width: 230 },
  { size: 63, feet: 133, width: 172 },
];

/** Back to front, with room between shoulders and a slight stagger at the feet. */
function formation(rows: Foe[][], campaign: 'fantasy' | 'chrome'): PortraitFigure[] {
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
        const cx = VIEW_WIDTH / 2 + shift + offset * pitch;
        const scale = 1 - Math.abs(offset) * 0.05;
        const side = Math.round(sideLimit * scale);
        return {
          ...foe,
          campaign,
          key: `${r}-${i}`,
          x: cx - side / 2,
          y: Math.round(feet - Math.abs(offset) * 5) - side,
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
          motion: figure.shape === 'automaton' ? 'still' : 'breathe',
        };
      }),
    ),
    'fantasy',
  );
}

type CrawlFoe = Foe & { figure: Extract<FigureView, { kind: 'monster' }> };

/** How one kind of crawl foe looks. */
function crawlFoe(
  ctx: WastesContext,
  { id, kind }: Pick<WastesEncounter, 'id' | 'kind'>,
): CrawlFoe {
  const machine = kind === 'machine' ? ctx.content.machines.find((m) => m.id === id) : undefined;
  const creature = kind === 'creature' ? ctx.content.creatures.find((c) => c.id === id) : undefined;
  const flies = machine && ctx.data.drones.find((d) => d.id === machine.drone)?.move.mode === 'fly';
  return {
    figure: {
      kind: 'monster',
      shape: machine
        ? 'automaton'
        : creature?.zombie
          ? 'walking-dead'
          : kind === 'npc'
            ? 'soldier'
            : 'beast',
      large: false,
    },
    portrait: machine?.portrait ?? creature?.portrait,
    motion: flies ? 'hover' : machine ? 'still' : 'breathe',
  };
}

/** A rung's boss or core, larger than its guards; a creature with no weapons looks like its kind. */
function leaderFoe(ctx: WastesContext, { boss }: LadderRung): Foe {
  const creature = boss && 'creature' in boss ? boss.creature : null;
  const beast = ctx.content.creatures.find((c) => c.id === creature && c.weapons.length === 0);
  const own = beast && crawlFoe(ctx, { kind: 'creature', id: beast.id });
  return {
    figure: {
      kind: 'monster',
      shape: own ? own.figure.shape : boss ? 'soldier' : 'automaton',
      large: true,
    },
    portrait: own?.portrait,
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
  return formation(rows, 'chrome');
}
