import { chooseSide, type Side } from '../../game/world/siege-sides.ts';
import { storm } from '../../game/world/storm.ts';
import type { World } from '../../game/world/types.ts';
import { sideChoices, stormView } from '../../render/siege-view.ts';
import { data } from '../builder/data.ts';
import { TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

/**
 * A side to take in each rivals' siege of the town (Phase 23d), or to keep out of it; and the
 * holders to drive out. `shut` is said where their gates are barred against the party.
 */
export function SiegeTab(props: { world: World; act: Act; shut: string | null }) {
  const { world: w, act } = props;
  const choices = sideChoices(w, data);
  const target = stormView(w, data);
  const side = (attacker: string, pick: Side) => () =>
    act(() => chooseSide(w, data, attacker, pick));
  return (
    <TownPages label="Siege">
      {choices.length > 0 && (
        <section aria-label="Take a side">
          {choices.map((c) => (
            <div key={c.attacker} data-row={c.attacker}>
              <p>
                {c.besiegers} besieges the town, held by {c.holder}. Fight for one side, and its
                next assault comes tonight, or keep out of it.
              </p>
              <div class="button-lines">
                <button type="button" onClick={side(c.attacker, 'attacker')}>
                  Fight for {c.besiegers}
                </button>
                <button type="button" onClick={side(c.attacker, 'defender')}>
                  Fight for {c.holder}
                </button>
                <button type="button" class="secondary" onClick={side(c.attacker, 'out')}>
                  Keep out of it
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
      {target && (
        <section aria-label="Storm the town">
          {props.shut && <p class="town-shut">{props.shut}</p>}
          <p>
            The party can drive the holders out alone: next, {target.name} ({target.fighters}{' '}
            {target.fighters === 1 ? 'fighter' : 'fighters'}).
          </p>
          <div class="button-lines">
            <button type="button" class="create" onClick={() => act(() => storm(w, data))}>
              Storm {target.name}
            </button>
          </div>
        </section>
      )}
    </TownPages>
  );
}
