import type { World } from '../../game/world/types.ts';
import { factionViews } from '../../render/faction-view.ts';
import { factionRows } from '../../render/window-rows.ts';
import { data } from '../builder/data.ts';
import { ListDetail, lines } from '../ListDetail.tsx';
import { PanelList } from './PanelPages.tsx';

/** The Dark Lands' factions as the party hears of them (Phase 13). */
export function FactionsPanel(props: { world: World }) {
  const rows = factionRows(factionViews(props.world, data));
  if (rows.length === 0) return null;
  return (
    <PanelList label="Factions">
      <ListDetail label="Factions" items={rows} text={(r) => lines(r.text)} />
    </PanelList>
  );
}
