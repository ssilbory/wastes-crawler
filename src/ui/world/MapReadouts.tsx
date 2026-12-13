// The overland map's readouts: where the party is, where it's headed, and how it stands.
import { describeDate } from '../../game/world/calendar.ts';
import type { World } from '../../game/world/types.ts';
import { crowns, lootText } from '../../render/town-view.ts';
import { hexKey } from '../../rules/hex.ts';
import { data } from '../builder/data.ts';

export function MapReadouts(props: {
  world: World;
  here: string;
  region: string;
  target: string;
  routeLength: number;
}) {
  const { world: w, here, target, routeLength } = props;
  return (
    <header class="world-bar exploration-readouts">
      <div>
        <small>Location</small>
        <strong>
          {here} ({hexKey(w.position)})
        </strong>
        <span class="location-region">{props.region}</span>
      </div>
      <div>
        <small>Target</small>
        <strong>
          {target}
          {routeLength > 0 && ` · ${routeLength} hex${routeLength === 1 ? '' : 'es'}`}
        </strong>
      </div>
      <div>
        <small>Status</small>
        <span class="date">{describeDate(data.content.overlandRules, w.day, w.quarter)}</span>
        <span>
          Rations {w.rations ? `d${w.rations}` : '0'} · Water {w.water ? `d${w.water}` : '0'}
        </span>
        <span>
          Purse: {crowns(w.purse)} · Loot: {lootText(w.loot)}
        </span>
      </div>
    </header>
  );
}
