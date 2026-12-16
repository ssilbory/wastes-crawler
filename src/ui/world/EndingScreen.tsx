import type { Realm } from '../../data/schemas/index.ts';
import { Pages } from '../Pages.tsx';

/** A realm's ending, shown once when the party reaches it (Sam's call): done, or keep going. */
export function EndingScreen(props: {
  ending: NonNullable<Realm['ending']>;
  onTitle: () => void;
  onContinue: () => void;
}) {
  return (
    <div class="screen centered">
      <section class="screen-card" aria-label="Journey's end">
        <h1>{props.ending.title}</h1>
        <Pages
          label="The ending"
          foot={
            <nav class="screen-foot" aria-label="After the journey">
              <button type="button" class="create" onClick={props.onTitle}>
                Return to the title screen
              </button>
              <button type="button" onClick={props.onContinue}>
                Keep adventuring
              </button>
            </nav>
          }
        >
          {props.ending.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </Pages>
      </section>
    </div>
  );
}
