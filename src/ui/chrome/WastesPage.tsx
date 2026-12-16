import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { PageTab } from '../../render/campaign-view.ts';
import { LogWindow } from '../LogWindow.tsx';
import { Popup } from '../Popup.tsx';
import { Tabs, panelProps } from '../tabs.tsx';
import { onPhone, useFightLayout } from './fight-layout.ts';
import { KeptPanels } from './KeptPanels.tsx';
import './wastes-page.css';

/**
 * A town or crew page: tabs over one panel, with the last refusal and the road log along the foot.
 * `side` stands beside them all; a phone has no room for it, nor for the log but behind a button.
 */
export function WastesPage<K extends string>(props: {
  label: string;
  tabs: readonly PageTab<K>[];
  tab: K;
  onTab: (tab: K) => void;
  panel: (tab: K) => ComponentChildren;
  side?: ComponentChildren;
  world: WastesWorld;
  message: string | null;
}) {
  const { tabs, world, message } = props;
  const layout = useFightLayout();
  const phone = onPhone(layout);
  const [reading, setReading] = useState(false);
  const shown = tabs.find((t) => t.key === props.tab) ?? tabs[0];
  const log = (
    <LogWindow
      label="Road log"
      newest="bottom"
      rows={4}
      fill={phone}
      live={!phone}
      lines={world.log.map((text, key) => ({ key, text }))}
    />
  );
  const alert = message && (
    <p class="error" role="alert">
      {message}
    </p>
  );
  return (
    <section class={`wastes-page wastes-page-${layout}`} aria-label={props.label}>
      {props.side && <div class="wastes-page-side">{props.side}</div>}
      <div class="wastes-page-head">
        {shown && (
          <Tabs
            id="wastes-page"
            label={props.label}
            selected={shown.key}
            onSelect={props.onTab}
            fallback="select"
            tabs={tabs.map(({ key, label, due }) => ({
              key,
              text: due ? `${label}: ${due}` : label,
              label: (
                <>
                  {label}
                  {due && (
                    <>
                      <span class="due-dot" aria-hidden="true" />
                      <span class="sr-only">: {due}</span>
                    </>
                  )}
                </>
              ),
            }))}
          />
        )}
        {phone && (
          <button type="button" class="secondary" onClick={() => setReading(true)}>
            Road log
          </button>
        )}
      </div>
      {shown ? (
        <div class="wastes-page-panel" {...panelProps('wastes-page', shown.key)}>
          <KeptPanels keys={tabs.map((t) => t.key)} shown={shown.key} panel={props.panel} />
        </div>
      ) : (
        <p class="wastes-page-panel">Nothing else on offer here.</p>
      )}
      <div class="wastes-page-foot">
        {phone ? (alert ?? <p class="wastes-latest">{world.log.at(-1)}</p>) : alert}
        {!phone && log}
      </div>
      {reading && (
        <Popup size="screen" label="Road log" title="Road log" onClose={() => setReading(false)}>
          {log}
        </Popup>
      )}
    </section>
  );
}
