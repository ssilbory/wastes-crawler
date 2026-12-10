import { blind } from '../../game/dungeon/light.ts';
import { levelOf } from '../../game/dungeon/levels.ts';
import { knownEdges } from '../../game/dungeon/secrets.ts';
import type { World } from '../../game/world/types.ts';
import { FACING_NAMES } from '../../render/automap-view.ts';
import { lightText, turnText } from '../../render/light-view.ts';
import { data } from '../builder/data.ts';

/** The bar over the dungeon view: where the party is, what lies ahead, and its light and time. */
export function DungeonReadouts(props: { world: World; trap: string | null }) {
  const w = props.world;
  const s = w.dungeon as NonNullable<World['dungeon']>;
  const { level } = levelOf(data, s.dungeon, s.level);
  const edge = blind(w, data) ? null : knownEdges(w, data)(s.at, s.facing);
  const target = w.encounter
    ? 'Encounter'
    : (props.trap ??
      (edge === 'door'
        ? 'Door ahead'
        : edge === 'open'
          ? 'Passage ahead'
          : edge
            ? 'Wall ahead'
            : 'Unknown'));
  return (
    <header class="world-bar exploration-readouts">
      <div>
        <small>Location</small>
        <strong>
          {level.name}, facing {FACING_NAMES[s.facing]}
        </strong>
      </div>
      <div>
        <small>Target</small>
        <strong>{target}</strong>
      </div>
      <div>
        <small>Status</small>
        <span>{lightText(w, data)}</span>
        <span>
          {turnText(w)} · Rations: {w.rations ? `d${w.rations}` : 'none'}
        </span>
      </div>
    </header>
  );
}
