import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { knownCwnFoes } from '../../render/cwn-foes-view.ts';

/** Every kind of foe the crew has met, how often met and beaten, and the numbers of those beaten. */
export function KnownFoesPanel(props: { ctx: WastesContext; world: WastesWorld }) {
  const foes = knownCwnFoes(props.ctx, props.world);
  return (
    <section class="sheet known-foes" aria-label="Known foes">
      {foes.length === 0 ? (
        <p>The crew hasn’t met any foes yet.</p>
      ) : (
        <dl>
          {foes.map((f) => (
            <div key={f.key}>
              <dt>{f.name}</dt>
              <dd>
                Met {f.met} {f.met === 1 ? 'time' : 'times'}, beaten {f.beaten}
              </dd>
              <dd>{f.stats ?? 'Beat one to learn its numbers.'}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
