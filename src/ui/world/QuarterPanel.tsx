import { Fragment } from 'preact';
import { campBrew } from '../../game/world/crafting.ts';
import type { Activity, Member, QuarterPlan, World } from '../../game/world/types.ts';
import { projectText } from '../../render/crafting-view.ts';
import { data } from '../builder/data.ts';
import { PagedCard } from '../PagedCard.tsx';
import { SAVES_LINK, usePersisted } from '../pwa.ts';

const ACTIVITIES: Record<Activity, string> = {
  rest: 'Rest',
  sleep: 'Sleep',
  'make-camp': 'Make camp',
  watch: 'Keep watch',
  forage: 'Forage',
  hunt: 'Hunt or fish',
  firewood: 'Gather firewood',
  craft: 'Craft',
  fletch: 'Fletch ammo',
  explore: 'Explore the hex',
};

interface Choice {
  id: string;
  name: string;
}

function MemberSelect(props: {
  label: string;
  members: Choice[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  return (
    <label>
      {props.label}{' '}
      <select
        value={props.value ?? ''}
        onChange={(e) => props.onChange((e.target as HTMLSelectElement).value || null)}
      >
        <option value="">Nobody</option>
        {props.members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The plan for the coming quarter, over the map, prefilled with the suggestion. */
export function QuarterPopOut(props: {
  world: World;
  members: Member[];
  /** Wilderness Guides who can lead the way. */
  guides: Choice[];
  plan: QuarterPlan;
  canHike: boolean;
  /** Space plays the quarter out too: a hex is targeted (MapScreen.tsx). */
  spacePlays?: boolean;
  /** No quest is under way: say where to find one. */
  noQuests?: boolean;
  onPlan: (plan: QuarterPlan) => void;
  onPass: () => void;
  /** Plays quarters toward the destination until it is reached or something needs the player. */
  onTravel: () => void;
  /** Targets the nearest known town (plans.ts, headForTown). */
  onNearestTown: () => void;
  destination: { label: string; hexes: number } | null;
  /** Why Travel on last stopped, or where Nearest town headed, while it still applies. */
  travelled: string | null;
  onHike: () => void;
  onCamp: () => void;
  onClose: () => void;
}) {
  const { plan } = props;
  const people = props.members.map((m) => ({ id: m.id, name: m.character.name }));
  const [persisted] = usePersisted();
  return (
    <PagedCard
      class="panel quarter-panel"
      label="Quarter plan"
      heading="This quarter"
      onClose={props.onClose}
      follow
      foot={
        <button
          type="button"
          class="create"
          aria-keyshortcuts={props.spacePlays ? 'Q Space' : 'Q'}
          onClick={props.onPass}
        >
          {plan.kind === 'hike' ? 'Hike' : 'Camp'} for the quarter
        </button>
      }
    >
      <div class="button-lines">
        {props.canHike && (
          <button type="button" aria-keyshortcuts="G" onClick={props.onTravel}>
            Travel on
          </button>
        )}
        <button type="button" class="secondary" onClick={props.onNearestTown}>
          Nearest town
        </button>
      </div>
      <div class="tabs" role="radiogroup" aria-label="Plan">
        <button
          type="button"
          role="radio"
          aria-checked={plan.kind === 'hike'}
          aria-keyshortcuts="H"
          disabled={!props.canHike}
          onClick={props.onHike}
        >
          Hike
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={plan.kind === 'camp'}
          aria-keyshortcuts="C"
          onClick={props.onCamp}
        >
          Camp
        </button>
      </div>
      {props.destination && (
        <p>
          Destination: {props.destination.label}
          {props.destination.hexes > 0 &&
            ` · ${props.destination.hexes} hex${props.destination.hexes === 1 ? '' : 'es'} along the route`}
        </p>
      )}
      {props.canHike && (
        <>
          <p class="hint">
            Travel on hikes by day and camps by night until the party arrives or something needs
            you.
          </p>
        </>
      )}
      {props.travelled && (
        <p class="bump" role="status">
          {props.travelled}
        </p>
      )}
      {!props.canHike && (
        <p class="hint">
          Click a hex on the map to set a destination, or Tab to the map and use the arrow keys and
          Enter.
        </p>
      )}
      {persisted === false && (
        // Sam's ask: until the browser agrees to keep saves, point to how.
        <p class="hint saves-hint">
          This browser may clear your saves when space runs low.{' '}
          <a href={SAVES_LINK}>Keep your saves</a>
        </p>
      )}
      {props.noQuests && (
        <p class="hint">No quests under way. A town's Quests tab has work on offer.</p>
      )}
      {plan.kind === 'hike' ? (
        <div class="roles">
          <MemberSelect
            label="Lead the way"
            members={[...people, ...props.guides]}
            value={plan.leader}
            onChange={(leader) => props.onPlan({ ...plan, leader })}
          />
          <MemberSelect
            label="Keep watch"
            members={people}
            value={plan.watcher}
            onChange={(watcher) => props.onPlan({ ...plan, watcher })}
          />
        </div>
      ) : (
        <div class="roles">
          {props.members.map((m) => {
            const brew = campBrew(props.world, data, m);
            const hint = `camp-brew-${m.id}`;
            return (
              <Fragment key={m.id}>
                <label>
                  {m.character.name}{' '}
                  <select
                    aria-describedby={brew ? hint : undefined}
                    value={plan.activities[m.id] ?? 'rest'}
                    onChange={(e) =>
                      props.onPlan({
                        kind: 'camp',
                        activities: {
                          ...plan.activities,
                          [m.id]: (e.target as HTMLSelectElement).value as Activity,
                        },
                      })
                    }
                  >
                    {Object.entries(ACTIVITIES).map(([id, name]) => (
                      <option key={id} value={id} disabled={id === 'craft' && !!brew?.reason}>
                        {id === 'craft' && brew ? 'Brew' : name}
                      </option>
                    ))}
                  </select>
                </label>
                {brew && (
                  <small class="hint" id={hint}>
                    {brew.batch && projectText(props.world, data, brew.batch)} {brew.reason}
                  </small>
                )}
              </Fragment>
            );
          })}
        </div>
      )}
    </PagedCard>
  );
}
