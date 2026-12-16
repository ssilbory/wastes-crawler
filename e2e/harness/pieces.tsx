// A page of the shared pieces no screen shows yet, built by shared-pieces.spec.ts.
import { render, type RefObject } from 'preact';
import { useRef, useState } from 'preact/hooks';
import '../../src/ui/theme/theme.css';
import '../../src/ui/theme/controls.css';
import '../../src/ui/world/popups.css';
import '../../src/ui/theme/frame.css';
import { LogWindow } from '../../src/ui/LogWindow.tsx';
import { Pager, type PagerHandle } from '../../src/ui/Pager.tsx';
import { Popup } from '../../src/ui/Popup.tsx';
import { Tabs } from '../../src/ui/tabs.tsx';

export interface Harness {
  add(...keys: string[]): void;
  remove(...keys: string[]): void;
  pick(key: string): void;
  show(key: string): void;
  log(line: string): void;
  ask(): void;
}

const ITEMS = Array.from({ length: 40 }, (_, i) => `Item ${i + 1}`);

function Pieces() {
  const [items, setItems] = useState(ITEMS);
  const [picked, setPicked] = useState<string | null>(null);
  const [lines, setLines] = useState(ITEMS);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const pager = useRef<PagerHandle>(null) as RefObject<PagerHandle>;
  (globalThis as unknown as { harness: Harness }).harness = {
    add: (...keys) => setItems((old) => [...keys, ...old]),
    pick: setPicked,
    remove: (...keys) => setItems((old) => old.filter((i) => !keys.includes(i))),
    show: (key) => pager.current?.show(key, true),
    log: (line) => setLines((old) => [...old, line]),
    ask: () => setAsking(true),
  };
  const list = (
    <Pager
      label="Stock"
      items={items}
      keyOf={(i) => i}
      row={(i, at) => `${at + 1}. ${i}`}
      selected={picked}
      onSelect={setPicked}
      filter={(i) => i}
      handle={pager}
    />
  );
  return (
    <main>
      <div id="column">{!open && list}</div>
      <p>Picked: {picked ?? 'nothing'}</p>
      <LogWindow
        label="Fight log"
        heading="Log"
        newest="bottom"
        rows={4}
        lines={lines.map((text, key) => ({ key, text, fresh: key === lines.length - 1 }))}
        onFull={() => setOpen(true)}
      />
      {open && (
        <Popup
          size="screen"
          label="Stock list"
          title="Stock list"
          // A new function each time, as most callers pass.
          onClose={() => setOpen(false)}
          footer={<button type="button">Buy</button>}
        >
          {list}
        </Popup>
      )}
      {asking && (
        // Tabs first and a pager of one page last: both hold buttons that can't take focus.
        <Popup size="card" label="Short list" modal onClose={() => setAsking(false)}>
          <Tabs
            id="short"
            label="Kinds"
            tabs={[
              { key: 'food', label: 'Food' },
              { key: 'fuel', label: 'Fuel' },
            ]}
            selected="food"
            onSelect={() => undefined}
            fallback="select"
          />
          <Pager label="Short" items={['Bread', 'Salt']} keyOf={(i) => i} row={(i) => i} rows={2} />
        </Popup>
      )}
    </main>
  );
}

render(<Pieces />, document.body);
