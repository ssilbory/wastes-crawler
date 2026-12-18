import { useState } from 'preact/hooks';
import type { CampPlan, WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  atCamp,
  buildGearMod,
  gearOffers,
  NO_WORKPLACE,
  rentHere,
  stripProblem,
} from '../../game/cwn/wastes/gear-build.ts';
import type { GearLine } from '../../game/cwn/wastes/modded-gear.ts';
import { startProject } from '../../game/cwn/wastes/mod-projects.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import { stripGearMod } from '../../game/cwn/wastes/strip.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { gearText, modName, offerText, stripNote } from '../../render/mod-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { cueDone } from '../sound.ts';
import { dollars } from './data.ts';
import './mod-bench.css';

export type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

const keyOf = ({ place }: GearLine) => `${place.owner}:${place.kind}:${place.at}`;

/**
 * Mods for pieces of gear of one kind of workplace (CWN 2.8.2): what's fitted, stripping it, and,
 * where that kind is worked on, building a new one.
 */
export function ModBench(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  gear: readonly GearLine[];
  /** The camp plan being made, whose watch a night after stripping keeps. */
  plan?: CampPlan;
  /** After stripping a mod that took the night as well. */
  onNight?: () => void;
}) {
  const { ctx, world, gear, plan } = props;
  const [item, setItem] = useState('');
  const [modId, setMod] = useState('');
  const [pay, setPay] = useState<Payment>('scrap');
  const [notice, setNotice] = useState('');
  const line = gear.find((g) => keyOf(g) === item) ?? gear[0];
  if (!line) return null;
  const { kind, mods } = line.target;
  const offers = gearOffers(ctx, world, line);
  const offer =
    offers.find((o) => o.mod.id === modId) ?? offers.find((o) => !o.problem) ?? offers[0];
  const here = rentHere(ctx, world, kind) !== null;
  const night = here && mods.length > 0 ? stripNote(ctx, world, plan) : null;
  const play = (fn: Parameters<Play>[0]) =>
    props.play((w, rng) => {
      setNotice(fn(w, rng) ?? '');
      return null;
    });
  const strip = (id: string) => {
    let done = false;
    play((w, rng) => {
      const why = stripGearMod(ctx, w, line.place, id, rng, plan);
      done = why === null;
      return why;
    });
    if (done && night) props.onNight?.();
  };
  const build = (id: string, free: boolean) =>
    play((w, rng) =>
      cueDone(
        atCamp(kind)
          ? startProject(ctx, w, line.place, id, pay)
          : buildGearMod(ctx, w, line.place, id, pay, rng, free),
        'coin',
      ),
    );
  return (
    <div class="mod-bench">
      <label>
        Work on
        <select value={keyOf(line)} onChange={(e) => setItem(e.currentTarget.value)}>
          {gear.map((g) => (
            <option key={keyOf(g)} value={keyOf(g)}>
              {gearText(ctx.data, g)}
            </option>
          ))}
        </select>
      </label>
      {mods.map((m) => {
        const problem = stripProblem(ctx, world, line.place, m.id);
        return (
          <div key={m.id} class="actions">
            <button type="button" disabled={problem !== null} onClick={() => strip(m.id)}>
              Strip {modName(ctx.data, kind, m.id)} ({night ? 'a day and a night' : 'a day'})
            </button>
            {problem && !(world.away && problem === NO_WORKPLACE[kind]) && (
              <span class="hint">{problem}</span>
            )}
          </div>
        );
      })}
      {night && <p class="hint">{night}</p>}
      {here && offer && (
        <>
          <label>
            Mod to build
            <select value={offer.mod.id} onChange={(e) => setMod(e.currentTarget.value)}>
              {offers.map((o) => (
                <option key={o.mod.id} value={o.mod.id}>
                  {o.mod.name}
                </option>
              ))}
            </select>
          </label>
          <p>{offerText(kind, offer)}</p>
          <p class="hint">{offer.mod.text}</p>
          <label>
            Pay for the mod in
            <select value={pay} onChange={(e) => setPay(e.currentTarget.value as Payment)}>
              <option value="scrap">scrap</option>
              <option value="bullets">bullets</option>
              <option value="credits">credits</option>
            </select>
          </label>
          {offer.problem && <p class="hint">Can’t build it: {offer.problem}.</p>}
          <div class="actions">
            <button
              type="button"
              disabled={offer.problem !== null}
              onClick={() => build(offer.mod.id, false)}
            >
              {atCamp(kind) ? 'Start' : 'Build'} {offer.mod.name}
            </button>
            {offer.free && (
              <button type="button" onClick={() => build(offer.mod.id, true)}>
                Use {offer.free.by}’s one free mod for this patient ({dollars(offer.free.dollars)}{' '}
                rent)
              </button>
            )}
          </div>
        </>
      )}
      <p role="status">{notice}</p>
    </div>
  );
}
