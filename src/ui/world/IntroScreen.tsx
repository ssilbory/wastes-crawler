import type { Intro } from '../../data/schemas/index.ts';
import { Pages } from '../Pages.tsx';

/** The setting in brief, shown once when a new world starts (Phase 16), the campaign's or a realm's. */
export function IntroScreen(props: { intro: Intro; onBegin: () => void }) {
  return (
    <div class="screen centered">
      <section class="screen-card" aria-label="Introduction">
        <h1>{props.intro.title}</h1>
        <Pages
          label="The story so far"
          foot={
            <button type="button" class="create" onClick={props.onBegin}>
              Begin the journey
            </button>
          }
        >
          {props.intro.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </Pages>
      </section>
    </div>
  );
}
