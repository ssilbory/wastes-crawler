import { hasLevelChoices, levelProgress } from './level-progress.ts';
import { LevelUpDialog } from './LevelUpDialog.tsx';
import { useState } from 'preact/hooks';
import type { Ladder, Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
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

/** "3 skill points, 1 Focus pick": what an operator has to spend. */
const toSpend = (o: Operator) =>
  `${o.skillPoints} skill points${o.pendingFoci > 0 ? `, ${o.pendingFoci} Focus pick` : ''}${o.pendingEdges > 0 ? ', an Edge pick' : ''}`;

/** Level-ups waiting at the rig (CWN 2.7.1). */
export function LevelUpPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onCharacter: (id: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const { crew } = props.world;
  const ready = crew.filter(hasLevelChoices);
  const { xp } = props.ctx.ladder;
  return (
    <section class="sheet crew-levels" id="crew-levels" tabIndex={-1} aria-label="Level ups">
      <h2>Crew and level ups</h2>
      <ul class="crew-sheets">
        {crew.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => props.onCharacter(o.id)}>
              {o.name} · Sheet and inventory
            </button>
            <span>{levelProgress(o)}</span>
          </li>
        ))}
      </ul>
      <p class="hint">
        Levels apply automatically. Each operator earns {xp.clearedSite} XP for clearing a crawl
        site and {xp.boss} XP for beating a boss. Road fights give no XP.
      </p>
      {ready.length === 0 && <p>No points or picks to spend.</p>}
      {ready.map((o) => (
        <div
          key={o.id}
          id={`crew-level-${o.id}`}
          tabIndex={-1}
          role="group"
          aria-label={`${o.name} levels up`}
        >
          <h3>
            {o.name}, level {o.level}: {toSpend(o)}
          </h3>
          <button type="button" onClick={() => setOpen(o.id)}>
            Spend points and picks
          </button>
        </div>
      ))}
      {open && (
        <LevelUpDialog
          ctx={props.ctx}
          world={props.world}
          id={open}
          play={props.play}
          onClose={() => setOpen(null)}
        />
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
