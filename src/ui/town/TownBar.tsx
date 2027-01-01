import type { Site } from '../../data/schemas/overland-content.ts';
import type { World } from '../../game/world/types.ts';
import { raidedText } from '../../render/setting-view.ts';
import { blockadeText } from '../../render/siege-view.ts';
import { crowns, lootText, tradeText } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { SLIM_TOWN, useMedia } from '../media.ts';
import { Pages } from '../Pages.tsx';
import { PartyButtons, type PartyScreen } from '../world/PartyButtons.tsx';
import { PartyPanel } from '../world/PartyPanel.tsx';
import { TownSkyline } from './TownSkyline.tsx';

interface TownProps {
  world: World;
  town: Site;
  held: string | null;
}

/** What the party should know of the town before it deals here: a siege, a raid, its haggler. */
function TownNews({ world: w, town, held }: TownProps) {
  const blockade = blockadeText(w, town.id);
  const raided = raidedText(w, town.id);
  const trade = tradeText(w, data);
  return (
    <>
      {blockade && <span class="raided">{blockade}</span>}
      {held && <span class="raided">{held}</span>}
      {raided && <span class="raided">{raided}</span>}
      {trade && <span class="trade">{trade}</span>}
    </>
  );
}

/**
 * The town's name, purse, loot and way out, with its picture, news and party where there is room;
 * a `small` window has those on the Town tab (TownFront).
 */
export function TownBar(
  props: TownProps & {
    small: boolean;
    onOpen: (screen: PartyScreen) => void;
    onLeave: () => void;
  },
) {
  const { world: w, town, small } = props;
  const slim = useMedia(SLIM_TOWN);
  const partyless = w.members.length === 0;
  return (
    <div class={slim ? 'world-bar slim-bar' : 'world-bar'}>
      <h1 class="date town-title">
        <span>{town.name}</span>
        {!small && <TownSkyline town={town} region={w.region} />}
      </h1>
      <div class="bar-status">
        <span>Purse: {crowns(w.purse)}</span>
        <span>Loot: {lootText(w.loot)}</span>
        {!small && <TownNews {...props} />}
      </div>
      <span class="bar-actions">
        {/* A phone finds these in the ☰ menu instead (ScreenWindows.tsx). */}
        {!partyless && !slim && (
          <span class="bar-party">
            <PartyButtons onOpen={props.onOpen} />
          </span>
        )}
        {!partyless && (
          <button type="button" class="create bar-go" onClick={props.onLeave}>
            Back to the map
          </button>
        )}
      </span>
      {!small && !partyless && <PartyPanel members={w.members} strip />}
    </div>
  );
}

/** The Town tab: the picture, the news and the party, where the bar has no room for them. */
export function TownFront(props: TownProps) {
  const { world: w, town } = props;
  return (
    <section class="panel town-panel town-front" aria-label="About the town">
      <Pages label={`About: ${town.name}`}>
        <TownSkyline town={town} region={w.region} />
        <div class="town-news">
          <TownNews {...props} />
        </div>
        {w.members.length > 0 && <PartyPanel members={w.members} strip />}
      </Pages>
    </section>
  );
}
