import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { isGraced } from '../../game/cwn/graced.ts';
import { isMage } from '../../game/cwn/magic.ts';
import { isSummoner } from '../../game/cwn/summoning.ts';
import {
  drink,
  identify,
  link,
  recharge,
  study,
  unlink,
} from '../../game/cwn/wastes/magic-items.ts';
import { pack, present } from '../../game/cwn/wastes/party.ts';
import { strainRoom } from '../../game/cwn/wastes/magic.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { strainedOf } from '../../render/campaign-view.ts';
import { magicRows, type MagicRow } from '../../render/kit-rows.ts';
import { elsewhereNote } from '../../render/split-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { Graced } from './GracedPanel.tsx';
import { KeptPanels } from '../KeptPanels.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';
import { Mage } from './MagePanel.tsx';
import { Summoner } from './SummonerPanel.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
interface Props {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
}

/** One of the crew: their System Strain (2.5.2), and whatever magic they work between fights. */
function Caster(props: Props & { o: Operator }) {
  const { ctx, world, o } = props;
  return (
    <>
      {strainedOf(world).includes(o) && (
        <p>
          {world.strain[o.id] ?? 0} System Strain, room for {strainRoom(ctx, world, o)} more
          {world.infected.includes(o.id)
            ? ' · Infected: 2 more every shift, none eased; Heal Injury, a doc, or an elixir cures it'
            : ' (a point eases each night)'}
        </p>
      )}
      {isMage(o) && <Mage {...props} />}
      {isSummoner(o) && <Summoner {...props} />}
      {isGraced(o) && <Graced {...props} />}
    </>
  );
}

/**
 * The crew's casters, and their magic items and grimoires at the rig (CWN 6.4.1, 6.4.2; docs/
 * rules-adaptation.md, Chrome Wastes magic items): identifying, linking, recharging, and study.
 */
export function MagicPanel({ ctx, world, play }: Props) {
  const [picked, setWho] = useState('');
  const here = present(world);
  const goods = pack(world);
  const who = (here.find((o) => o.id === picked) ?? here[0])?.id ?? '';
  const holds = goods.magic.length + goods.grimoires.length > 0;
  const rows = magicRows(ctx, world, who);
  const casters = rows.flatMap((r) => (r.is.kind === 'crew' ? [r.key] : []));
  const actions = ({ key, is }: MagicRow) => {
    if (is.kind === 'crew') return null;
    const button = (label: string, fn: Parameters<Play>[0]) => (
      <button type="button" onClick={() => play(fn)}>
        {label}
      </button>
    );
    if (is.kind === 'grimoire') return button('Study a shift', (w) => study(ctx, w, who, key));
    return (
      <>
        {is.unknown && button('Identify', (w) => identify(ctx, w, who, key))}
        {is.elixir
          ? button('Drink', (w, rng) => drink(ctx, w, rng, key, who))
          : button('Link', (w) => link(ctx, w, who, key))}
        {is.linked && button('Unlink', (w) => unlink(ctx, w, key))}
        {is.wand && button('Recharge', (w) => recharge(ctx, w, key))}
      </>
    );
  };
  return (
    <section class="panel wastes-panel" aria-label="Magic">
      <h2 class="sr-only">Magic</h2>
      {holds && (
        <div class="wastes-panel-head">
          <label>
            <span>Items for</span>
            <select aria-label="Who" value={who} onChange={(e) => setWho(e.currentTarget.value)}>
              {here.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <ListDetail
        label="Casters and magic items"
        items={rows}
        note={elsewhereNote(world, 'magic')}
        empty={elsewhereNote(world, 'magic')}
        text={(row) => (
          <>
            <KeptPanels
              keys={casters}
              shown={row.is.kind === 'crew' ? row.key : null}
              panel={(key) => {
                const is = rows.find((r) => r.key === key)?.is;
                return (
                  is?.kind === 'crew' && (
                    <Caster ctx={ctx} world={world} play={play} o={is.operator} />
                  )
                );
              }}
            />
            {lines(row.text)}
          </>
        )}
        actions={actions}
      />
    </section>
  );
}
