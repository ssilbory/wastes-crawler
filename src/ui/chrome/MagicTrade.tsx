import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { itemLabel } from '../../game/cwn/wastes/magic-items.ts';
import { buyMagic, magicStock, magicWorth, sellMagic } from '../../game/cwn/wastes/magic-market.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { dollars } from './data.ts';
import { cueDone } from '../sound.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** Magic at a trade post (docs/rules-adaptation.md, Chrome Wastes magic items). */
export function MagicTrade(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  pay: 'bullets' | 'scrap';
}) {
  const { ctx, world, play, pay } = props;
  if (!world.magic) return null;
  const stock = magicStock(ctx, world);
  const spellName = (id: string) => ctx.data.spells.find((s) => s.id === id)?.name ?? id;
  const unlinked = world.stash.magic.filter((m) => !m.linked);
  return (
    <>
      {stock.length > 0 && <h3>Magic on the shelf</h3>}
      <ul>
        {stock.map((g) => (
          <li key={g.id}>
            {g.name} · {dollars(g.price)}{' '}
            <button
              type="button"
              aria-label={`Buy ${g.name}`}
              onClick={() => play((w) => cueDone(buyMagic(ctx, w, g.id, pay), 'coin'))}
            >
              Buy
            </button>
          </li>
        ))}
      </ul>
      {unlinked.length + world.stash.grimoires.length > 0 && <h3>Sell magic</h3>}
      <ul>
        {[
          ...unlinked.map((m) => ({ uid: m.uid, name: itemLabel(ctx, m) })),
          ...world.stash.grimoires.map((g) => ({
            uid: g.uid,
            name: `Grimoire of ${spellName(g.spell)}`,
          })),
        ].map((x) => (
          <li key={x.uid}>
            {x.name} · {dollars(magicWorth(ctx, x.uid, world))}{' '}
            <button
              type="button"
              aria-label={`Sell ${x.name}`}
              onClick={() => play((w) => sellMagic(ctx, w, x.uid, pay))}
            >
              Sell
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
