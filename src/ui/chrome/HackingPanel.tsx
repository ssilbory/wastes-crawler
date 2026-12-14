import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { Result } from '../../game/cwn/advance.ts';
import { deckOf, fileSlots, linkOf, loadPrograms, useDeck } from '../../game/cwn/hacking.ts';
import {
  buyProgram,
  dropProgram,
  programs,
  writeProgram,
  writeRoom,
} from '../../game/cwn/wastes/codesmith.ts';
import { priceHere, siteHere } from '../../game/cwn/wastes/sites.ts';
import { buyRemoteLink, sellPaydata } from '../../game/cwn/wastes/paydata.ts';
import { replaceOperator, type WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';
import { dollars } from './data.ts';
import { cueDone } from '../sound.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** One operator's deck, link, Access, programs, and what they can buy or write. */
function Hacker(props: { ctx: WastesContext; world: WastesWorld; o: Operator; play: Play }) {
  const { ctx, world, o, play } = props;
  const all = programs(ctx);
  const [pick, setPick] = useState(all[0]?.id ?? '');
  const [pay, setPay] = useState<'scrap' | 'bullets'>('scrap');
  const deck = deckOf(ctx.data, o);
  const decks = o.inventory.filter((i) => i.kind === 'deck');
  const codesmith = siteHere(ctx, world)?.services.codesmith === true;
  const apply = (fn: (x: Operator) => Result) =>
    play((w) => {
      const r = fn(w.crew.find((x) => x.id === o.id) as Operator);
      if (!r.ok) return r.reason;
      replaceOperator(w, o.id, r.operator);
      return null;
    });
  const name = (id: string) => all.find((p) => p.id === id)?.name ?? id;
  const link = linkOf(o);
  return (
    <div role="group" aria-label={`${o.name}'s deck`}>
      <h3>
        {o.name}:{' '}
        {deck
          ? `${deck.name} (Memory ${deck.memory}, CPU ${deck.cpu}, Shielding ${deck.shielding})`
          : 'no deck'}
      </h3>
      <p class="hint">
        Access {world.access[o.id] ?? 0} today ·{' '}
        {link === 'cranial-jack'
          ? 'Cranial Jack'
          : link === 'vr-crown'
            ? 'VR crown (-1)'
            : 'no way to jack in'}
        {' · '}
        {o.programs.filter((p) => p.from === 'written').length} of {writeRoom(o)} written programs
        kept up
      </p>
      {decks.length > 0 && (
        <Select
          label="Deck in use"
          value={o.deck ?? ''}
          options={[
            { value: '', label: 'none' },
            ...decks.map((d) => ({ value: d.id, label: d.id })),
          ]}
          onChange={(v) =>
            apply((x) => useDeck(ctx.data, x, v === '' ? null : v, fileSlots(world, x)))
          }
        />
      )}
      <ul>
        {o.programs.map((p) => (
          <li key={p.id}>
            <label class="check">
              <input
                type="checkbox"
                checked={o.loaded.includes(p.id)}
                onChange={() =>
                  apply((x) =>
                    loadPrograms(
                      ctx.data,
                      x,
                      x.loaded.includes(p.id)
                        ? x.loaded.filter((l) => l !== p.id)
                        : [...x.loaded, p.id],
                      fileSlots(world, x),
                    ),
                  )
                }
              />
              {name(p.id)} ({p.kind}, {p.from}){o.onStick.includes(p.id) && ' · on stick'}
            </label>{' '}
            <button type="button" onClick={() => play((w) => dropProgram(w, o.id, p.id))}>
              Drop
            </button>
          </li>
        ))}
      </ul>
      <div class="actions">
        <Select
          label="Program"
          value={pick}
          options={all.map((p) => ({
            value: p.id,
            label: `${p.name} (${p.kind})${codesmith ? ` · ${dollars(priceHere(ctx, world, p.cost))}` : ''}`,
          }))}
          onChange={setPick}
        />
        {codesmith && (
          <>
            <select
              aria-label="Pay the codesmith in"
              value={pay}
              onChange={(e) => setPay((e.target as HTMLSelectElement).value as 'scrap' | 'bullets')}
            >
              <option value="scrap">scrap</option>
              <option value="bullets">bullets</option>
            </select>
            <button
              type="button"
              onClick={() => play((w) => cueDone(buyProgram(ctx, w, o.id, pick, pay), 'coin'))}
            >
              Buy
            </button>
          </>
        )}
        {(o.skills.program ?? -1) >= 1 && (
          <button
            type="button"
            onClick={() => play((w, rng) => writeProgram(ctx, w, rng, o.id, pick))}
          >
            Write it ({7 - (o.skills.program as number)} days)
          </button>
        )}
      </div>
    </div>
  );
}

/** The crew's hacking kit (CWN 3.7, 4.1.3, 4.3), and a settlement's codesmith. */
export function HackingPanel(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  const codesmith = siteHere(ctx, world)?.services.codesmith === true;
  const hackers = world.crew.filter(
    (o) => codesmith || o.programs.length > 0 || o.inventory.some((i) => i.kind === 'deck'),
  );
  if (hackers.length === 0 && world.stash.paydata.length === 0) return null;
  const site = siteHere(ctx, world);
  return (
    <section class="sheet" aria-label="Hacking">
      <h2>Hacking{codesmith ? ': codesmith here' : ''}</h2>
      {world.crew.length > 1 && (
        <p class="hint">
          Use Sheet and inventory to move a program to another crew member’s active deck.
        </p>
      )}
      <p class="hint">{world.stash.remoteLinks} remote link kits in the rig.</p>
      {codesmith && (
        <button
          type="button"
          onClick={() => play((w) => cueDone(buyRemoteLink(ctx, w, 'scrap'), 'coin'))}
        >
          Buy a remote link kit ({dollars(priceHere(ctx, world, ctx.networks.rules.remoteLinkCost))}
          , scrap)
        </button>
      )}
      {world.stash.paydata.length > 0 && (
        <ul aria-label="Paydata">
          {world.stash.paydata.map((p, i) => (
            <li key={i}>
              Paydata from {p.site}, worth {dollars(p.value)}{' '}
              {site?.services.trade && (
                <>
                  <button
                    type="button"
                    onClick={() => play((w) => sellPaydata(ctx, w, i, 'scrap'))}
                  >
                    Sell for scrap
                  </button>{' '}
                  <button
                    type="button"
                    onClick={() => play((w) => sellPaydata(ctx, w, i, 'bullets'))}
                  >
                    Sell for bullets
                  </button>
                </>
              )}
              {site?.services.credits && (
                <button
                  type="button"
                  onClick={() => play((w) => sellPaydata(ctx, w, i, 'credits'))}
                >
                  Sell for credits
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {hackers.map((o) => (
        <Hacker key={o.id} ctx={ctx} world={world} o={o} play={play} />
      ))}
    </section>
  );
}
