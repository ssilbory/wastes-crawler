import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GroundPlace } from '../../../data/schemas/cwn/index.ts';
import { hitsOf, type Beat } from '../../../render/foot/beats.ts';
import { chestOf, muzzleOf } from '../../../render/foot/foot-lines.ts';
import { footScene, turnKey, type More, type Turned } from '../../../render/foot/foot-scene.ts';
import { PIXEL } from '../../../render/foot/foot-shape.ts';
import type { FreeSpot } from '../../../render/foot/foot-cover.ts';
import type { FootFighter } from '../../../render/foot/foot-view.ts';
import type { BattleEffects } from '../../../render/fight-cues.ts';
import { paintScene, type Drawn } from './foot-canvas.ts';
import { Blow, Numbers } from './FootBlow.tsx';
import { FootThreat } from './FootThreat.tsx';
import { FreeCover } from './FreeCover.tsx';
import { Plate } from './Plate.tsx';
import { useBox } from './use-box.ts';

export type Mark = 'acting' | 'target' | null;

/**
 * The fight from the side (Sam's call, 2026-12-26): the crew on the left and the foes on the right,
 * in columns by range with melee in the middle, drawn on a street, in the wastes, or in a tunnel,
 * with a plate over each for their name and health and a tag over free cover. Press one to pick it;
 * "+N more" shows those who don't fit.
 */
export function FootScene(props: {
  fighters: readonly FootFighter[];
  place: GroundPlace;
  /** Cover with room behind it, and how many pieces the side with the most has. */
  free: readonly FreeSpot[];
  pieces: number;
  /** The foes show what they mean to do. */
  plans: boolean;
  /** The free spot picked. */
  spot: string | null;
  canTake: (spot: string) => boolean;
  onSpot: (spot: string) => void;
  actor: string | null;
  target: string | null;
  canPick: (f: FootFighter) => boolean;
  onPick: (f: FootFighter) => void;
  /** The one attack being told, or the numbers from the last step. */
  beat: Beat | null;
  /** The crew's last attack, which fades over the numbers. */
  own: Beat | null;
  fx: BattleEffects;
  stamp: number;
}) {
  const { fighters, actor, target, beat } = props;
  const { ref, box } = useBox();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [turned, setTurned] = useState<Turned>({});
  const [pointed, setPointed] = useState<string | null>(null);
  // Someone new to act or to aim at comes into view.
  useLayoutEffect(() => setTurned({}), [actor, target]);
  const scene = footScene(
    fighters.map((f) => f.stander),
    box,
    turned,
    { free: props.free, pieces: props.pieces, plans: props.plans },
  );
  const by = new Map(fighters.map((f) => [f.id, f]));
  const markOf = (id: string): Mark =>
    beat
      ? id === beat.actor
        ? beat.side === 'party'
          ? 'acting'
          : 'target'
        : null
      : id === actor
        ? 'acting'
        : id === target
          ? 'target'
          : null;
  const shown = scene.standing.map((standing) => ({
    standing,
    fighter: by.get(standing.id) as FootFighter,
  }));
  const drawn = shown.map(({ standing, fighter }): Drawn => ({
    standing,
    figure: fighter.figure,
    mark: markOf(fighter.id),
    struck:
      beat !== null &&
      hitsOf(beat).some((h) => h.target === fighter.id && (h.kind === 'hit' || h.kind === 'shock')),
    gone: fighter.fate === 'fled',
  }));
  const [w, h] = [Math.ceil(box.w / PIXEL), Math.ceil(box.h / PIXEL)];
  const look = JSON.stringify([w, h, props.place, scene, drawn, props.spot]);
  useLayoutEffect(() => {
    if (canvas.current && box.w > 0)
      paintScene(canvas.current, scene, props.place, drawn, props.spot);
  }, [look]);
  const place = (id: string) => shown.find((s) => s.standing.id === id);
  const blow = beat ?? props.own;
  const from = blow && place(blow.actor);
  /** The foe pointed at if it means its turn for someone, else the one aimed at, and whom for. */
  const threat = [pointed, target].flatMap((id) => {
    const victim = beat ? null : by.get(id ?? '')?.plan?.target;
    const [foe, prey] = victim ? [place(id as string), place(victim)] : [];
    return foe && prey ? [{ foe, prey }] : [];
  })[0];
  const more = (m: More) => {
    const who = m.side === 'party' ? 'friends' : 'foes';
    const key = turnKey(m.side, m.band);
    return (
      <button
        key={key}
        type="button"
        class="foot-more-here"
        style={{ left: m.box.x, top: m.box.y, width: m.box.w, height: m.box.h }}
        aria-label={`${m.count} more ${who} at ${m.band} range: show the next`}
        onClick={() => setTurned({ ...turned, [key]: (turned[key] ?? 0) + 1 })}
      >
        +{m.count} more
      </button>
    );
  };
  return (
    <div
      ref={ref}
      class={`foot-scene foot-scene-${scene.plate}${props.plans ? ' foot-planned' : ''}${fighters.some((f) => f.team.length > 0) ? ' foot-tagged' : ''}`}
      role="group"
      aria-label="The fight"
      data-place={props.place}
      style={{ '--foot-art': `${scene.size * PIXEL}px` }}
    >
      <canvas
        ref={canvas}
        width={w}
        height={h}
        style={{ width: w * PIXEL, height: h * PIXEL }}
        aria-hidden="true"
      />
      {scene.columns.map((c, i) => (
        <span
          key={i}
          class={`foot-band${c.label === 'Melee' ? ' foot-band-melee' : ''}`}
          style={{ left: c.x0, width: c.x1 - c.x0 }}
          aria-hidden="true"
        >
          {c.label}
        </span>
      ))}
      {threat && (
        <FootThreat
          from={muzzleOf(threat.foe.standing, threat.foe.fighter.figure)}
          to={chestOf(threat.prey.standing, threat.prey.fighter.figure)}
          box={box}
        />
      )}
      {(['party', 'enemy'] as const).map((side) => (
        <section key={side} aria-label={side === 'party' ? 'Your crew' : 'Foes'}>
          {shown
            .filter((s) => s.fighter.side === side)
            .map(({ standing, fighter }) => (
              <Plate
                key={fighter.id}
                at={standing}
                fighter={fighter}
                room={scene.plate}
                mark={markOf(fighter.id)}
                onPoint={(on) => setPointed(on ? fighter.id : null)}
                onPick={!beat && props.canPick(fighter) ? () => props.onPick(fighter) : null}
              >
                {!beat && <Numbers key={props.stamp} floats={props.fx.numbers.get(fighter.id)} />}
              </Plate>
            ))}
          {scene.free
            .filter((f) => f.side === side)
            .map((at) => (
              <FreeCover
                key={at.spot}
                at={at}
                of={props.free.find((f) => f.spot === at.spot) as FreeSpot}
                small={scene.plate === 'small'}
                picked={at.spot === props.spot}
                onPick={!beat && props.canTake(at.spot) ? () => props.onSpot(at.spot) : null}
              />
            ))}
          {!beat && scene.more.filter((m) => m.side === side).map(more)}
        </section>
      ))}
      {blow &&
        from &&
        hitsOf(blow).map((hit) => {
          const to = place(hit.target);
          return (
            to && (
              <Blow
                key={
                  beat ? `${beat.actor}-${hit.target}-${beat.text}` : `${props.stamp}-${hit.target}`
                }
                beat={{ ...blow, ...hit }}
                many={blow.others.length > 0}
                fades={!beat}
                from={muzzleOf(from.standing, from.fighter.figure)}
                to={chestOf(to.standing, to.fighter.figure)}
                box={box}
              />
            )
          );
        })}
    </div>
  );
}
