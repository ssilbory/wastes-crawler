import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { deckOf, linkOf } from '../../game/cwn/hacking.ts';
import {
  buyProgram,
  programs,
  writeProgram,
  writeRoom,
  writtenCount,
  type Program,
} from '../../game/cwn/wastes/codesmith.ts';
import { priceHere, siteHere } from '../../game/cwn/wastes/sites.ts';
import { buyRemoteLink, sellPaydata } from '../../game/cwn/wastes/paydata.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';
import { dollars } from './data.ts';
import { cueDone } from '../sound.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** One operator's link, Access, the way to their inventory, and what they can buy or write. */
function Hacker(props: {
  ctx: WastesContext;
  world: WastesWorld;
  o: Operator;
  play: Play;
  onCharacter: (id: string) => void;
}) {
  const { ctx, world, o, play } = props;
  const all = programs(ctx);
  const [pick, setPick] = useState(all[0]?.id ?? '');
  const [pay, setPay] = useState<'scrap' | 'bullets'>('scrap');
  const deck = deckOf(ctx.data, o);
  const codesmith = siteHere(ctx, world)?.services.codesmith === true;
  const link = linkOf(o);
  const price = (p: Program) => {
    if (o.programs.some((x) => x.id === p.id)) return ' · owned';
    return codesmith ? ` · ${dollars(priceHere(ctx, world, p.cost))}` : '';
  };
  return (
    <div role="group" aria-label={`${o.name}'s deck`}>
      <h3>
        {o.name}: {deck ? deck.name : 'no deck'}
      </h3>
      <p class="hint">
        Access {world.access[o.id] ?? 0} today ·{' '}
        {link === 'cranial-jack'
          ? 'Cranial Jack'
          : link === 'vr-crown'
            ? 'VR crown (-1)'
            : 'no way to jack in'}
        {' · '}
        {writtenCount(o)} of {writeRoom(o)} written programs kept up
      </p>
      <div class="actions">
        <Select
          label="Program"
          value={pick}
          options={all.map((p) => ({
            value: p.id,
            label: `${p.name} (${p.kind})${price(p)}`,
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
        <button
          type="button"
          aria-label={`Open ${o.name}'s inventory`}
          onClick={() => props.onCharacter(o.id)}
        >
          Inventory
        </button>
      </div>
    </div>
  );
}

/** The crew's hacking kit (CWN 3.7, 4.1.3, 4.3), and a settlement's codesmith. */
export function HackingPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onCharacter: (id: string) => void;
}) {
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
      <p class="hint">
        {world.stash.remoteLinks} remote link kits in the rig. Manage decks and move programs in
        each operator’s inventory.
      </p>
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
        <Hacker
          key={o.id}
          ctx={ctx}
          world={world}
          o={o}
          play={play}
          onCharacter={props.onCharacter}
        />
      ))}
    </section>
  );
}
