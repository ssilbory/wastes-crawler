import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { foeName } from '../../game/cwn/wastes/meetings.ts';
import { passBy } from '../../game/cwn/wastes/encounters.ts';
import { heldBy } from '../../game/cwn/wastes/captives.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import { fightWays } from '../../game/cwn/wastes/threat.ts';
import { driveOff, run } from '../../game/cwn/wastes/road.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { play as playSound } from '../sound.ts';
import { useWastesThreat } from './useWastesThreat.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** After running or driving off: `win` once the crew is clear, `lose` if it is lost. */
export function roadGetaway(w: WastesWorld): void {
  if (w.over) playSound('lose');
  else if (!w.encounter) playSound('win');
}

/**
 * What waits on the road: who, whether they mean harm, how a fight looks, and fighting, running,
 * or passing by.
 */
export function EncounterPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onFight: (fromRig: boolean) => void;
  /** Runs from foes in vehicles some other way (the chase screen keeps the dice). */
  onRun?: () => void;
}) {
  const { ctx, world, play, onFight } = props;
  const enc = world.encounter;
  // Foes who mean no harm are weighed only when asked, as the crew may never fight them.
  const [asked, setAsked] = useState<WastesWorld['encounter']>(null);
  const threat = useWastesThreat(ctx, world, Boolean(enc && (enc.hostile || asked === enc)));
  if (!enc) return null;
  const line = viewOf(ctx.content, world.map).map.encounters[
    enc.entry
  ] as WastesContext['content']['maps'][number]['encounters'][number];
  const rigChoice = fightWays(ctx, world).includes('rig');
  const held = heldBy(ctx, world, line);
  const attack = enc.hostile ? 'Fight' : 'Attack';
  return (
    <div role="group" aria-label="Encounter">
      <p>
        <strong>
          {enc.count} × {foeName(ctx, line)}
        </strong>{' '}
        {enc.ambush === 'surprised'
          ? 'hit the camp before anyone wakes.'
          : enc.ambush === 'spotted'
            ? 'creep up on the camp, but the crew saw them coming.'
            : enc.caught
              ? 'have the rig.'
              : enc.hostile
                ? `come at the rig${line.ride ? ' in their vehicles' : ' on foot'}.`
                : 'watch the rig pass.'}
      </p>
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
      <div class="actions">
        <button type="button" class="create" onClick={() => onFight(false)}>
          {rigChoice ? `${attack} on foot` : enc.hostile ? attack : 'Attack them'}
        </button>
        {rigChoice && (
          <button type="button" onClick={() => onFight(true)}>
            {attack} from the rig
          </button>
        )}
        {enc.hostile && !enc.caught && enc.ambush !== 'surprised' && world.rig.hp > 0 && (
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
          <button type="button" onClick={() => play((w) => passBy(w))}>
            Drive on
          </button>
        )}
      </div>
    </div>
  );
}
