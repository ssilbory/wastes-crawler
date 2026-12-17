import type { Ladder, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { seeEnding } from '../../game/cwn/crawl/ladder.ts';
import { Pages } from '../Pages.tsx';

/** The ending (Sam's call): read once, then the crew roams on. */
export function EndingScreen(props: {
  ending: Ladder['ending'];
  play: (fn: (w: WastesWorld) => string | null) => void;
}) {
  const { ending } = props;
  return (
    <div class="screen centered">
      <section class="screen-card" aria-label="The ending">
        <h1>{ending.title}</h1>
        <Pages
          label="The ending"
          foot={
            <button
              type="button"
              class="create"
              onClick={() =>
                props.play((w) => {
                  seeEnding(w);
                  return null;
                })
              }
            >
              Keep roaming
            </button>
          }
        >
          {ending.text.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Pages>
      </section>
    </div>
  );
}
