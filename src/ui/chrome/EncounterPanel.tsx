import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { foeName } from '../../game/cwn/wastes/meetings.ts';
import { passBy } from '../../game/cwn/wastes/encounters.ts';
import { heldBy } from '../../game/cwn/wastes/captives.ts';
import { walking } from '../../game/cwn/wastes/party.ts';
import { groupRides } from '../../game/cwn/wastes/party-side.ts';
import { fightFrom, fightVehicles } from '../../render/fleet-view.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import { fightWays } from '../../game/cwn/wastes/threat.ts';
import { driveOff, run } from '../../game/cwn/wastes/road.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { foesDo, rigFight } from '../../render/split-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { play as playSound } from '../sound.ts';
import { Pages } from '../Pages.tsx';
import { PopOut } from '../world/PopOut.tsx';
import { useWastesThreat } from './useWastesThreat.ts';
import './paged-card.css';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** After running or driving off: `win` once the crew is clear, `lose` if it is lost. */
export function roadGetaway(w: WastesWorld): void {
  if (w.over) playSound('lose');
  else if (!w.encounter) playSound('win');
}

interface Props {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onFight: (fromRig: boolean) => void;
  /** Runs from foes in vehicles some other way (the chase screen keeps the dice). */
  onRun?: () => void;
}

type Line = WastesContext['content']['maps'][number]['encounters'][number];

const lineOf = (ctx: WastesContext, w: WastesWorld, entry: number) =>
  viewOf(ctx.content, w.map).map.encounters[entry] as Line;

/** What waits on the road: who, whether they mean harm, and how a fight looks. */
export function EncounterText({ ctx, world }: Pick<Props, 'ctx' | 'world'>) {
  const enc = world.encounter;
  // Foes who mean no harm are weighed only when asked, as the crew may never fight them.
  const [asked, setAsked] = useState<WastesWorld['encounter']>(null);
  const threat = useWastesThreat(ctx, world, Boolean(enc && (enc.hostile || asked === enc)));
  if (!enc) return null;
  const line = lineOf(ctx, world, enc.entry);
  const held = heldBy(ctx, world, line);
  const atRig = rigFight(ctx, world);
  return (
    <>
      {atRig && (
        <p>
          <strong>{atRig.at}.</strong> {atRig.who}
        </p>
      )}
      <p>
        <strong>
          {enc.count} × {foeName(ctx, line)}
        </strong>{' '}
        {foesDo(world, Boolean(line.ride))}
      </p>
      {walking(world) && enc.hostile && (
        <p>The rig is out of reach: the party must fight on foot.</p>
      )}
      {enc.hostile && fightVehicles(ctx, world) && <p>{fightVehicles(ctx, world)}</p>}
      {held && <p>{held.text}</p>}
      <div class="threat" aria-live="polite">
        {!enc.hostile && asked !== enc ? (
          <button type="button" class="secondary" onClick={() => setAsked(enc)}>
            Weigh the odds
          </button>
        ) : (
          (threat ?? ['Weighing the odds…']).map((text) => (
            <p key={text} class="hint">
              {text}
            </p>
          ))
        )}
      </div>
    </>
  );
}

/** Fighting what waits on the road, running from it, or passing by. */
export function EncounterActions(props: Props) {
  const { ctx, world, play, onFight } = props;
  const enc = world.encounter;
  if (!enc) return null;
  const line = lineOf(ctx, world, enc.entry);
  const rigChoice = fightWays(ctx, world).includes('rig');
  const attack = enc.hostile ? 'Fight' : 'Attack';
  return (
    <div class="actions">
      <button type="button" class="create" onClick={() => onFight(false)}>
        {rigChoice ? `${attack} on foot` : enc.hostile ? attack : 'Attack them'}
      </button>
      {rigChoice && (
        <button type="button" onClick={() => onFight(true)}>
          {attack} from {fightFrom(ctx, world)}
        </button>
      )}
      {enc.hostile &&
        !enc.caught &&
        enc.ambush !== 'surprised' &&
        !walking(world) &&
        groupRides(world) && (
          <button
            type="button"
            onClick={() =>
              line.ride && props.onRun
                ? props.onRun()
                : play((w, rng) => {
                    const why = line.ride ? run(ctx, w, rng) : driveOff(ctx, w, rng);
                    if (why === null) roadGetaway(w);
                    return why;
                  })
            }
          >
            {line.ride ? 'Run' : 'Drive off'}
          </button>
        )}
      {!enc.hostile && (
        <button type="button" onClick={() => play((w, rng) => passBy(ctx, w, rng))}>
          {walking(world) ? 'Walk on' : 'Drive on'}
        </button>
      )}
    </div>
  );
}

/** A meeting on the road, on a card over the map. */
export function EncounterPanel(props: Props) {
  return (
    <PopOut label="Encounter">
      <div class="paged-card" role="group" aria-label="Encounter">
        <Pages label="Who it is" foot={<EncounterActions {...props} />}>
          <EncounterText ctx={props.ctx} world={props.world} />
        </Pages>
      </div>
    </PopOut>
  );
}
