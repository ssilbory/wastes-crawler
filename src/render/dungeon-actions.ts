// What the party can do where it stands underground (docs/rules-adaptation.md, Dungeon
// exploration), and which of it stays in the bar on a phone. Pure.
import type { GameData } from '../game/character/context.ts';
import { burrowers } from '../game/dungeon/burrow.ts';
import { exitLabel, stairsHere } from '../game/dungeon/explore.ts';
import { levelOf } from '../game/dungeon/levels.ts';
import { knownTrapAhead } from '../game/dungeon/traps.ts';
import { nearestStairs } from '../game/dungeon/walk.ts';
import type { World } from '../game/world/types.ts';
import { castersOf, SIGIL } from '../game/world/waygates.ts';
import type { Cell } from '../rules/grid.ts';

export type DungeonDeed =
  | { kind: 'climb' | 'disarm' | 'tread' | 'search' | 'camp' }
  | { kind: 'walk'; to: Cell }
  | { kind: 'burrow' | 'sigil'; by: string };

export interface DungeonAction {
  key: string;
  label: string;
  deed: DungeonDeed;
  /** The way out, lit as the screen's main one (Sam's call). */
  lit: boolean;
  /** In the bar on a phone too, rather than behind Actions. */
  bar: boolean;
}

/** The way to another level, or out, where the party stands; null away from any. */
export function stairsLabel(w: World, data: GameData): string | null {
  const stairs = stairsHere(w, data);
  if (!w.dungeon || !stairs) return null;
  return 'surface' in stairs.to
    ? exitLabel(data, w.dungeon.dungeon)
    : `Take the stairs to ${levelOf(data, w.dungeon.dungeon, stairs.to.level).level.name}`;
}

/**
 * Every action open to the party, or none in an encounter. The way to another level and a known
 * trap ahead come first (Sam's calls).
 */
export function dungeonActions(
  w: World,
  data: GameData,
  now: { walking: boolean; canCamp: boolean },
): DungeonAction[] {
  if (!w.dungeon || w.encounter) return [];
  const act = (label: string, deed: DungeonDeed, { bar = false, lit = false } = {}) => ({
    key: 'by' in deed ? `${deed.kind}-${deed.by}` : deed.kind,
    label,
    deed,
    lit,
    bar,
  });
  const stairs = stairsHere(w, data);
  const climb = stairsLabel(w, data);
  const trap = knownTrapAhead(w, data);
  const away = now.walking ? null : nearestStairs(w, data);
  return [
    ...(stairs && climb
      ? [act(climb, { kind: 'climb' }, { bar: true, lit: 'surface' in stairs.to })]
      : []),
    ...(trap
      ? [
          act(`Disarm the ${trap.name} (1 turn)`, { kind: 'disarm' }, { bar: true }),
          act(`Step onto the ${trap.name}`, { kind: 'tread' }, { bar: true }),
        ]
      : []),
    ...(away ? [act('Walk to the stairs', { kind: 'walk', to: away })] : []),
    act('Search (1 turn)', { kind: 'search' }),
    ...burrowers(w).map((m) =>
      act(`${m.character.name}: dig through the wall ahead (1 turn)`, { kind: 'burrow', by: m.id }),
    ),
    ...castersOf(w, SIGIL).map((m) =>
      act(`${m.character.name}: escape to the surface with the Ochre Sigil`, {
        kind: 'sigil',
        by: m.id,
      }),
    ),
    ...(now.canCamp ? [act('Camp', { kind: 'camp' })] : []),
  ];
}
