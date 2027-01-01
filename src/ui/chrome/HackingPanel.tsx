import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { linkOf } from '../../game/cwn/hacking.ts';
import {
  buyProgram,
  programs,
  writeProgram,
  writeRoom,
  writtenCount,
  type Program,
} from '../../game/cwn/wastes/codesmith.ts';
import { buyRemoteLink, sellPaydata } from '../../game/cwn/wastes/paydata.ts';
import { onFoot, pack } from '../../game/cwn/wastes/party.ts';
import { priceHere, siteHere } from '../../game/cwn/wastes/sites.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { hackRows } from '../../render/kit-rows.ts';
import { elsewhereNote } from '../../render/split-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';
import { cueDone } from '../sound.ts';
import { dollars } from './data.ts';
import { KeptPanels } from '../KeptPanels.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';
import { PaySelect } from './PaySelect.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

const LINKS = { 'cranial-jack': 'Cranial Jack', 'vr-crown': 'VR crown (-1)' } as const;

/** One operator's link, and the programs they can buy or write. */
function Hacker(props: { ctx: WastesContext; world: WastesWorld; o: Operator; play: Play }) {
  const { ctx, world, o, play } = props;
  const all = programs(ctx);
  const [pick, setPick] = useState(all[0]?.id ?? '');
  const [pay, setPay] = useState<'scrap' | 'bullets'>('scrap');
  const codesmith = siteHere(ctx, world)?.services.codesmith === true;
  const link = linkOf(o);
  const price = (p: Program) => {
    if (o.programs.some((x) => x.id === p.id)) return ' · owned';
    return codesmith ? ` · ${dollars(priceHere(ctx, world, p.cost))}` : '';
  };
  return (
    <>
      <p>
        {link ? LINKS[link] : 'no way to jack in'} · {writtenCount(o)} of {writeRoom(o)} written
        programs kept up
      </p>
      <Select
        label="Program"
        value={pick}
        placeholder={false}
        options={all.map((p) => ({ value: p.id, label: `${p.name} (${p.kind})${price(p)}` }))}
        onChange={setPick}
      />
      <p class="hint">{all.find((p) => p.id === pick)?.text}</p>
      <div class="actions">
        {codesmith && (
          <>
            <button
              type="button"
              onClick={() => play((w) => cueDone(buyProgram(ctx, w, o.id, pick, pay), 'coin'))}
            >
              Buy
            </button>
            <PaySelect
              label="in"
              name="Pay the codesmith in"
              pays={['scrap', 'bullets']}
              value={pay}
              onChange={setPay}
            />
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
    </>
  );
}

/** The crew's hacking kit (CWN 3.7, 4.1.3, 4.3), and a settlement's codesmith. */
export function HackingPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onCharacter: OpenSheet;
}) {
  const { ctx, world, play } = props;
  const codesmith = siteHere(ctx, world)?.services.codesmith === true;
  const rows = hackRows(ctx, world);
  return (
    <section class="panel wastes-panel" aria-label="Hacking">
      <h2 class="sr-only">Hacking{codesmith ? ': codesmith here' : ''}</h2>
      <div class="wastes-panel-head">
        <span>
          {pack(world).remoteLinks} remote link kits {onFoot(world) ? 'carried' : 'in the rig'}
        </span>
        {codesmith && (
          <button
            type="button"
            class="secondary"
            onClick={() => play((w) => cueDone(buyRemoteLink(ctx, w, 'scrap'), 'coin'))}
          >
            Buy a remote link kit (
            {dollars(priceHere(ctx, world, ctx.networks.rules.remoteLinkCost))}, scrap)
          </button>
        )}
      </div>
      <ListDetail
        label="Hackers and paydata"
        items={rows}
        empty={elsewhereNote(world, 'paydata')}
        note={`Manage decks and move programs in each operator’s inventory. ${elsewhereNote(world, 'paydata') ?? ''}`}
        text={(row) => (
          <>
            <KeptPanels
              keys={rows.flatMap((r) => (r.is.kind === 'crew' ? [r.key] : []))}
              shown={row.is.kind === 'crew' ? row.key : null}
              panel={(key) => {
                const is = rows.find((r) => r.key === key)?.is;
                return (
                  is?.kind === 'crew' && (
                    <Hacker ctx={ctx} world={world} o={is.operator} play={play} />
                  )
                );
              }}
            />
            {lines(row.text)}
          </>
        )}
        actions={({ is }) => {
          if (is.kind === 'paydata')
            return is.takes.map((pay) => (
              <button
                key={pay}
                type="button"
                onClick={() => play((w) => sellPaydata(ctx, w, is.at, pay))}
              >
                Sell for {pay}
              </button>
            ));
          return (
            <button
              type="button"
              class="secondary"
              aria-label={`Open ${is.operator.name}'s inventory`}
              onClick={() => props.onCharacter(is.operator.id, 'deck')}
            >
              Inventory
            </button>
          );
        }}
      />
    </section>
  );
}
