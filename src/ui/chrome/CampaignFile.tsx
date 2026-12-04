import { useRef, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { parseWastesWorld, wastesWorldText } from '../../game/cwn/wastes/save.ts';
import { levelsOf, mapOf } from '../../game/cwn/crawl/levels.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import { download } from '../editor-store.ts';
import type { Slot } from '../storage.ts';
import { wastesCtx } from './data.ts';

export function CampaignFile(props: {
  slot: Slot;
  taken: boolean;
  world: WastesWorld | null;
  restore: (world: WastesWorld) => boolean;
}) {
  const [pending, setPending] = useState<WastesWorld | null>(null);
  const [message, setMessage] = useState('');
  const selection = useRef(0);
  async function read(file: File) {
    const chosen = ++selection.current;
    setMessage('');
    setPending(null);
    try {
      const text = await file.text();
      if (chosen !== selection.current) return;
      const world = parseWastesWorld(text);
      if (!world) throw new Error();
      const view = viewOf(wastesCtx.content, world.map);
      if (!view.inside(world.position)) throw new Error();
      const crawl = world.crawl;
      if (crawl) {
        const site = wastesCtx.crawl.sites.find((s) => s.id === crawl.site);
        if (!site || view.site(world.position)?.crawl !== site.id) throw new Error();
        const level = levelsOf(wastesCtx, world, site)[crawl.level];
        if (!level || !mapOf(level).inBounds(crawl.at)) throw new Error();
      }
      setPending(world);
    } catch {
      if (chosen !== selection.current) return;
      setMessage('This file could not be read as a Chrome Wastes campaign.');
    }
  }
  return (
    <>
      {props.world && (
        <button
          onClick={() =>
            props.world &&
            download(`chrome-wastes-slot-${props.slot}.json`, wastesWorldText(props.world))
          }
        >
          Export campaign
        </button>
      )}
      <label>
        Import campaign into slot {props.slot}
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const input = event.currentTarget;
            const file = input.files?.[0];
            input.value = '';
            if (file) void read(file);
          }}
        />
      </label>
      {pending && (
        <div>
          <p>
            Day {pending.day} · {pending.crew.map((o) => o.name).join(', ')}
          </p>
          <button
            onClick={() => {
              if (props.restore(pending)) {
                setPending(null);
                setMessage(`Imported into slot ${props.slot}.`);
              } else setMessage('Could not save the campaign in browser storage.');
            }}
          >
            {props.taken ? 'Replace slot with imported campaign' : 'Save imported campaign'}
          </button>
          <button onClick={() => setPending(null)}>Cancel import</button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </>
  );
}
