import type { Job, WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  cannotHandIn,
  handInJob,
  jobBoard,
  jobGiversHere,
  takeJob,
} from '../../game/cwn/jobs/board.ts';
import { heldAt, stepOf } from '../../game/cwn/jobs/content.ts';
import { nextLines } from '../../game/cwn/jobs/next.ts';
import { jobTaken } from '../../game/cwn/jobs/open.ts';
import { pack } from '../../game/cwn/wastes/party.ts';
import { buyRemoteLink } from '../../game/cwn/wastes/paydata.ts';
import { priceHere } from '../../game/cwn/wastes/sites.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { rigReason } from '../../render/split-view.ts';
import { jobNote, jobPay, lockedLast, lockReason } from '../../render/job-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { cueDone } from '../sound.ts';
import { dollars } from './data.ts';
import { Pages } from '../Pages.tsx';

interface Props {
  ctx: WastesContext;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}

/** What handing a job in is called: a datafile's sale names its price. */
function handInLabel({ ctx, world }: Props, job: Job): string {
  const o = stepOf(ctx.jobs, world, job.id);
  if (o?.kind !== 'fetch') return 'Collect the pay';
  const goods = pack(world);
  const file = goods.paydata[heldAt(goods, job.id, o)];
  return job.reward.fileValue && file
    ? `Deliver datafile for ${dollars(file.value)}`
    : 'Hand it over';
}

/** A job not taken yet: its pitch and pay, and what has to be done first. */
function Offer(props: Props & { job: Job }) {
  const { ctx, world, play, job } = props;
  const locked = lockReason(ctx, world, job);
  const reason = `job-lock-${job.id}`;
  return (
    <>
      <p>{job.summary}</p>
      <p class="hint">Pay: {jobPay(job)}</p>
      <button
        type="button"
        disabled={locked !== null}
        aria-describedby={locked ? reason : undefined}
        onClick={() => play((w, rng) => takeJob(ctx, w, rng, job.id))}
      >
        Accept contract
      </button>
      {locked && (
        <span id={reason} class="hint">
          {' '}
          {locked}
        </span>
      )}
    </>
  );
}

/** A job taken: its next step and where, handing it in here, and what it opened once done. */
function Taken(props: Props & { job: Job }) {
  const { ctx, world, play, job } = props;
  const note = jobNote(ctx, world, job.id);
  const payable = cannotHandIn(ctx, world, job.id) === null;
  const step = stepOf(ctx.jobs, world, job.id)?.kind;
  // Cargo and escorts stay in the rig.
  const waits = step === 'deliver' || step === 'escort' ? rigReason(world) : null;
  return (
    <>
      <p>{note?.text}</p>
      {payable && (
        <button
          type="button"
          onClick={() => play((w, rng) => cueDone(handInJob(ctx, w, rng, job.id), 'coin'))}
        >
          {handInLabel(props, job)}
        </button>
      )}
      {!payable && note?.status !== 'Completed' && (
        <p class="hint">{note?.where ?? note?.status}</p>
      )}
      {waits && <p class="hint">{waits}</p>}
      {note?.status === 'Completed' && (
        <>
          {nextLines(ctx, world, job).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <button
            type="button"
            onClick={() => play((w) => cueDone(buyRemoteLink(ctx, w, 'credits'), 'coin'))}
          >
            Buy a remote link kit (
            {dollars(priceHere(ctx, world, ctx.networks.rules.remoteLinkCost))} credits)
          </button>
          <p class="hint">
            The Hacking tab under Crew and rig sells programs, and takes scrap for a kit.
          </p>
        </>
      )}
    </>
  );
}

/** Everyone offering jobs in this settlement, and their jobs (docs/rules-adaptation.md, Jobs). */
export function JobBoard(props: Props) {
  const { ctx, world } = props;
  return (
    <>
      {jobGiversHere(ctx, world).map((g) => {
        const jobs = lockedLast(ctx, world, jobBoard(ctx, world, g.id));
        return (
          <section key={g.id} class="panel wastes-panel" aria-label={`Jobs from ${g.name}`}>
            <Pages label={`Jobs: ${g.name}`}>
              <h2>Jobs: {g.name}</h2>
              <p class="hint">{g.text}</p>
              {jobs.length === 0 && <p>No more work for the crew here.</p>}
              <ul class="job-list">
                {jobs.map((job) => (
                  <li key={job.id}>
                    <div role="group" aria-label={job.name}>
                      <h3>{job.name}</h3>
                      {jobTaken(ctx, world, job) ? (
                        <Taken {...props} job={job} />
                      ) : (
                        <Offer {...props} job={job} />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Pages>
          </section>
        );
      })}
    </>
  );
}
