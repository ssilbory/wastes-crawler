import type { Ladder, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { nextRung, rungOf, seeEnding } from '../../game/cwn/crawl/ladder.ts';
import { jobOf } from '../../game/cwn/jobs/content.ts';
import { ladderOf } from '../../game/cwn/wastes/setting.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { jobJournal } from '../../render/job-view.ts';
import { nextNotes } from '../../render/next-jobs.ts';
import type { Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { JobEntry, SetCourse } from './JobJournal.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * The jobs under way and those to take next, the next boss to hunt, and what the beaten ones gave
 * away. Without `onCourse` (in a fight or a site) no course can be set.
 */
export function LeadsPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  onCourse: ((to: Hex) => void) | null;
}) {
  const { ctx, world } = props;
  const next = nextRung(ctx, world);
  const site = next && ctx.crawl.sites.find((s) => s.id === next.site);
  const map = next && ctx.content.maps.find((m) => m.sites.some((s) => s.crawl === next.site));
  const jobs = jobJournal(ctx, world);
  const active = jobs.filter((n) => n.status !== 'Completed');
  // A finished job stays only for what it opened.
  const unlocked = jobs.filter(
    (n) => n.status === 'Completed' && jobOf(ctx.jobs, n.id).reward.unlock,
  );
  return (
    <section class="sheet" aria-label="Leads">
      <h2>Leads</h2>
      {active.map((n) => (
        <JobEntry key={n.id} note={n} />
      ))}
      {nextNotes(ctx, world).map((n) => (
        <div key={n.id}>
          <JobEntry note={n} />
          <SetCourse name={n.name} to={n.course} onCourse={props.onCourse} />
        </div>
      ))}
      {unlocked.map((n) => (
        <JobEntry key={n.id} note={n} />
      ))}
      {next ? (
        <p>
          <strong>{next.boss?.name ?? next.coreName}</strong>, at {site?.name} ({map?.name}):{' '}
          {next.briefing}
        </p>
      ) : (
        <p>{ladderOf(ctx, world).climbed}</p>
      )}
      {world.ladder.beaten.length > 0 && (
        <ol>
          {world.ladder.beaten.map((id) => (
            <li key={id}>{rungOf(ctx, id).intel}</li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The ending (Sam's call): read once, then the crew roams on. */
export function EndingScreen(props: { ending: Ladder['ending']; play: Play }) {
  const { ending } = props;
  return (
    <div class="builder chrome-list">
      <main>
        <section class="sheet" aria-label="The ending">
          <h1>{ending.title}</h1>
          {ending.text.map((p) => (
            <p key={p}>{p}</p>
          ))}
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
        </section>
      </main>
    </div>
  );
}
