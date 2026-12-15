import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { dropProgram } from '../../game/cwn/wastes/codesmith.ts';
import { transferBlock } from '../../game/cwn/wastes/storage.ts';
import type { Rng } from '../../rules/rng.ts';
import { ConfirmButton } from '../confirm.tsx';
import { programName } from './data.ts';

/** Drops one of an operator's programs for good, at the rig. */
export function DropProgram(props: {
  operator: Operator;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { operator: o, world } = props;
  const [choice, setChoice] = useState('');
  const [notice, setNotice] = useState('');
  if (world.crawl || transferBlock(world, o.id)) return null;
  if (!o.programs.length && !notice) return null;
  const id = o.programs.some((p) => p.id === choice) ? choice : '';
  const drop = () =>
    props.play((w) => {
      setNotice(dropProgram(w, o.id, id) ?? `Dropped ${programName(id)}.`);
      return null;
    });
  return (
    <div
      class="drop-program"
      role="group"
      aria-label="Drop a program"
      data-inventory-key="drop"
      tabIndex={-1}
    >
      {o.programs.length > 0 && (
        <>
          <label>
            Drop a program for good
            <select
              value={id}
              onChange={(e) => {
                setChoice(e.currentTarget.value);
                setNotice('');
              }}
            >
              <option value="">Choose a program</option>
              {o.programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {programName(p.id)} · {p.kind}
                  {p.from === 'written' && ' · written'}
                </option>
              ))}
            </select>
          </label>
          {id && (
            <ConfirmButton key={id} confirm={`Drop ${programName(id)} for good`} onConfirm={drop}>
              Drop
            </ConfirmButton>
          )}
        </>
      )}
      <span role="status">{notice}</span>
    </div>
  );
}
