import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { leaveRig } from '../../game/cwn/wastes/leave.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { sentence } from '../../render/job-view.ts';
import { leaveNotes, leaveSummary, stayRows } from '../../render/split-view.ts';
import { leaveView } from '../../render/wastes-split.ts';
import type { Rng } from '../../rules/rng.ts';
import { Pages } from '../Pages.tsx';
import { Popup } from '../Popup.tsx';
import { Stepper } from './Stepper.tsx';
import './leave-rig.css';
import './wastes-page.css';

const BULLETS = 10;

/** Leaving the rig: who stays with it, what those who go take, and what it means. */
export function LeavePopup(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
  onClose: () => void;
}) {
  const { ctx, world, onClose } = props;
  const [stay, setStay] = useState<readonly string[]>([]);
  /** Null follows the even share for those who go. */
  const [bullets, setBullets] = useState<number | null>(null);
  const [fuel, setFuel] = useState(0);
  const [vehicle, setVehicle] = useState<string | null>(null);
  const leaving = { stay, fuel, vehicle, ...(bullets === null ? {} : { bullets }) };
  const view = leaveView(ctx, world, leaving);
  const taken = bullets ?? view.bullets.share;
  const toggle = (id: string) =>
    setStay(stay.includes(id) ? stay.filter((x) => x !== id) : [...stay, id]);
  const foot = (
    <div class="leave-foot">
      <p id="leave-summary" class={view.problem ? 'hud-warn' : undefined} aria-live="polite">
        {view.problem ? sentence(view.problem) : leaveSummary(view, taken, fuel)}
      </p>
      <button
        type="button"
        class="create"
        disabled={view.problem !== null}
        aria-describedby="leave-summary"
        onClick={() => {
          onClose();
          props.play((w) => leaveRig(ctx, w, leaving));
        }}
      >
        Leave the rig
      </button>
    </div>
  );
  return (
    <Popup
      size="screen"
      class="wastes-popup leave-popup"
      label="Leave the rig"
      title="Leave the rig"
      onClose={onClose}
    >
      <Pages label="Leaving the rig" foot={foot}>
        <h3>Who stays with the rig?</h3>
        <div class="stay-rows" role="group" aria-label="Who stays with the rig">
          {stayRows(ctx, world).map((r) => {
            const stays = stay.includes(r.id);
            return (
              <label key={r.id} class="stay-row">
                <input type="checkbox" checked={stays} onChange={() => toggle(r.id)} />
                <span>
                  {r.name} <small>{r.line}</small>
                </span>
                <span class="stay-state">{stays ? 'Stays' : 'Goes'}</span>
              </label>
            );
          })}
        </div>
        {view.vehicles.length > 0 && (
          <div class="leave-takes" role="radiogroup" aria-label="How the party goes">
            <h3>How the party goes</h3>
            {[{ uid: null, name: null }, ...view.vehicles].map((v) => (
              <label key={v.uid ?? 'foot'}>
                <input
                  type="radio"
                  name="leave-vehicle"
                  checked={vehicle === v.uid}
                  onChange={() => setVehicle(v.uid)}
                />
                {v.name === null ? 'On foot' : `In the ${v.name.toLowerCase()}`}
              </label>
            ))}
          </div>
        )}
        <div class="leave-takes" role="group" aria-label="What the party takes">
          <h3>What the party takes</h3>
          <Stepper
            label="Bullets"
            value={taken}
            most={view.bullets.most}
            step={BULLETS}
            whole
            onChange={setBullets}
          />
          <button
            type="button"
            class="secondary"
            disabled={bullets === null}
            onClick={() => setBullets(null)}
          >
            Even share: {view.bullets.share}
          </button>
          <Stepper label="Fuel" value={fuel} most={view.fuel} step={1} onChange={setFuel} />
        </div>
        <h3>What it means</h3>
        {leaveNotes(ctx, world, view).map((n) => (
          <p key={n}>{n}</p>
        ))}
      </Pages>
    </Popup>
  );
}
