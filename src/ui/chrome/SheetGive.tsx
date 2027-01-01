import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { transfer } from '../../game/cwn/wastes/transfers.ts';
import { giveRows, takers } from '../../render/program-rows.ts';
import type { Act } from './CharacterDialog.tsx';
import { wastesCtx as ctx } from './data.ts';
import { ListDetail, lines } from '../ListDetail.tsx';

/** Handing one thing or program at a time to another of the crew. */
export function SheetGive(props: { operator: Operator; world: WastesWorld; act: Act }) {
  const { operator: o, world, act } = props;
  const [to, setTo] = useState('');
  const target = world.crew.find((x) => x.id === to && x.id !== o.id);
  return (
    <section class="wastes-panel" aria-label="Crew transfers">
      <ListDetail
        label="To give"
        items={giveRows(ctx, world, o)}
        empty="Nothing to give."
        text={(r) => {
          const program = r.gives.kind === 'program';
          return (
            <>
              <label class="sheet-taker">
                <span>{program ? 'Move to active deck' : 'Give to'}</span>
                <select value={target?.id ?? ''} onChange={(e) => setTo(e.currentTarget.value)}>
                  <option value="">Choose a crew member</option>
                  {takers(ctx, world, o, program).map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>
              {lines(r.text)}
            </>
          );
        }}
        actions={(r) => (
          <button
            type="button"
            disabled={!target}
            onClick={() =>
              target &&
              act(
                (w, rng) => transfer(ctx, w, rng, o.id, target.id, r.gives),
                `Moved ${r.name} to ${target.name}.`,
              )
            }
          >
            {r.label}
          </button>
        )}
      />
    </section>
  );
}
