import { useState } from 'preact/hooks';
import { beginWorking } from '../../game/world/workings.ts';
import type { World } from '../../game/world/types.ts';
import { workingRows } from '../../render/window-rows.ts';
import { workingsView, type WorkingOffer } from '../../render/working-view.ts';
import { data } from '../builder/data.ts';
import { ListDetail } from '../ListDetail.tsx';
import { PanelList } from './PanelPages.tsx';

/**
 * Magical Workings (docs/rules-adaptation.md, Major projects: Workings): those under way or
 * standing, and those the party could begin where it stands, led by its best spellcaster with
 * hired mages if it chooses.
 */
export function WorkingsPanel(props: { world: World; onChange: () => void }) {
  const w = props.world;
  const [hired, setHired] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [show, setShow] = useState<{ key: string; open: true } | null>(null);
  const view = workingsView(w, data, hired);
  const rows = workingRows(view);
  if (rows.length === 0) return null;
  const begin = (o: WorkingOffer, double: boolean) => {
    const r = beginWorking(w, data, o.id, o.lead?.id ?? '', hired, double);
    setMessage(r.ok ? null : r.reason);
    // The new one is the last of those begun.
    const made = workingRows(workingsView(w, data, hired))
      .filter((x) => !x.offer)
      .at(-1);
    if (r.ok && made) setShow({ key: made.key, open: true });
    props.onChange();
  };
  const offerText = (o: WorkingOffer) => (
    <>
      <p>{o.text}</p>
      <label>
        Hired mages ({view.hireFee} crowns each){' '}
        <select
          value={hired}
          onChange={(e) => setHired(Number((e.target as HTMLSelectElement).value))}
        >
          {Array.from({ length: view.hiredMost + 1 }, (_, n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {o.lead && (
        <p class="hint">
          {o.lead.name} leads: {o.lead.points} points, and {o.lead.help} of help.
        </p>
      )}
      {o.blocked && <p class="hint">{o.blocked}</p>}
    </>
  );
  return (
    <PanelList label="Workings" message={message}>
      <ListDetail
        label="Workings"
        items={rows}
        show={show}
        text={(r) => (r.offer ? offerText(r.offer) : <p>{r.line}</p>)}
        actions={({ offer: o }) =>
          o?.lead &&
          !o.blocked && (
            <div class="actions" role="group" aria-label={`Begin ${o.name}`}>
              <button type="button" onClick={() => begin(o, false)}>
                Begin ({o.cost} crowns, {o.days} days)
              </button>
              <button type="button" onClick={() => begin(o, true)}>
                At double cost ({o.doubleCost} crowns, {o.doubleDays} days)
              </button>
            </div>
          )
        }
      />
    </PanelList>
  );
}
