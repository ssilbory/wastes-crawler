import type { Ref } from 'preact';
import type { World } from '../../game/world/types.ts';
import { raidedText } from '../../render/setting-view.ts';
import { blockadeText } from '../../render/siege-view.ts';
import { crowns, lootText, tradeText } from '../../render/town-view.ts';
import type { Site } from '../../data/schemas/overland-content.ts';
import { data } from '../builder/data.ts';
import { PHONE, UPRIGHT_PHONE, useMedia } from '../media.ts';
import { PartyButtons, type PartyScreen } from '../world/PartyButtons.tsx';
import { PartyPanel } from '../world/PartyPanel.tsx';
import { TownSkyline } from './TownSkyline.tsx';

/**
 * The town's name, purse, loot and way out. Its picture, news and party share the bar where there
 * is room; an upright phone pins the bar alone and leaves them to the page (town-bar.css), and a
 * sideways one leaves it the news.
 */
export function TownBar(props: {
  bar: Ref<HTMLDivElement>;
  world: World;
  town: Site;
  held: string | null;
  onOpen: (screen: PartyScreen) => void;
  onLeave: () => void;
}) {
  const { world: w, town, held } = props;
  const slim = useMedia(UPRIGHT_PHONE);
  const phone = useMedia(PHONE);
  const partyless = w.members.length === 0;
  const skyline = <TownSkyline town={town} region={w.region} />;
  const blockade = blockadeText(w, town.id);
  const raided = raidedText(w, town.id);
  const trade = tradeText(w, data);
  const news = (blockade || held || raided || trade) && (
    <>
      {blockade && <span class="raided">{blockade}</span>}
      {held && <span class="raided">{held}</span>}
      {raided && <span class="raided">{raided}</span>}
      {trade && <span class="trade">{trade}</span>}
    </>
  );
  const party = !partyless && <PartyPanel members={w.members} strip />;
  return (
    <>
      <div ref={props.bar} class={slim ? 'world-bar slim-bar' : 'world-bar'}>
        <h1 class="date town-title">
          <span>{town.name}</span>
          {!slim && skyline}
        </h1>
        <div class="bar-status">
          <span>Purse: {crowns(w.purse)}</span>
          <span>Loot: {lootText(w.loot)}</span>
          {!phone && news}
        </div>
        <span class="bar-actions">
          {/* A phone finds these in the ☰ menu instead (mobile.css). */}
          {!partyless && (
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
        {!slim && party}
      </div>
      {(slim || (phone && news)) && (
        <div class="town-front">
          {slim && skyline}
          <div class="town-news">{news}</div>
          {slim && <div class="exploration-party">{party}</div>}
        </div>
      )}
    </>
  );
}
