import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { isMage } from '../../game/cwn/magic.ts';
import { itemOf } from '../../game/cwn/wastes/links.ts';
import {
  drink,
  identify,
  itemLabel,
  link,
  recharge,
  study,
  unlink,
} from '../../game/cwn/wastes/magic-items.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * The crew's magic items and grimoires at the rig (CWN 6.4.1, 6.4.2; docs/rules-adaptation.md,
 * Chrome Wastes magic items): identifying, linking, recharging wands, elixirs, and study.
 */
export function TreasurePanel(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  const [who, setWho] = useState(world.crew[0]?.id ?? '');
  const { magic, grimoires } = world.stash;
  if (magic.length === 0 && grimoires.length === 0) return null;
  const name = (id: string | null) => world.crew.find((o) => o.id === id)?.name ?? 'someone gone';
  const t = ctx.rules.magic.treasure.grimoire;
  return (
    <section class="sheet" aria-label="Magic items">
      <h2>Magic items</h2>
      <Select
        label="Who"
        value={who}
        options={world.crew.map((o) => ({ value: o.id, label: o.name }))}
        onChange={setWho}
      />
      <ul>
        {magic.map((m) => {
          const item = itemOf(ctx, m.item);
          const label = itemLabel(ctx, m);
          return (
            <li key={m.uid}>
              {label}
              {m.charges !== null && m.identified ? ` (${m.charges} charges)` : ''}
              {m.linked ? ` · linked to ${name(m.linked)}` : ''}{' '}
              <span class="actions">
                {!m.identified && (
                  <button type="button" onClick={() => play((w) => identify(ctx, w, who, m.uid))}>
                    Identify
                  </button>
                )}
                {item?.kind === 'elixir' ? (
                  <button
                    type="button"
                    onClick={() => play((w, rng) => drink(ctx, w, rng, m.uid, who))}
                  >
                    Drink
                  </button>
                ) : (
                  <button type="button" onClick={() => play((w) => link(ctx, w, who, m.uid))}>
                    Link
                  </button>
                )}
                {m.linked && (
                  <button type="button" onClick={() => play((w) => unlink(ctx, w, m.uid))}>
                    Unlink
                  </button>
                )}
                {item?.kind === 'wand' && m.identified && (
                  <button type="button" onClick={() => play((w) => recharge(ctx, w, m.uid))}>
                    Recharge
                  </button>
                )}
              </span>
            </li>
          );
        })}
        {grimoires.map((g) => {
          const spell = ctx.data.spells.find((s) => s.id === g.spell)?.name ?? g.spell;
          const mage = world.crew.find((o) => o.id === who);
          return (
            <li key={g.uid}>
              Grimoire of {spell}
              {mage && isMage(mage) ? ` (${g.studied[who] ?? 0} of ${t.shifts} shifts)` : ''}{' '}
              <button type="button" onClick={() => play((w) => study(ctx, w, who, g.uid))}>
                Study a shift
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
