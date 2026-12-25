import { buyMount, mountPrice, mountSellPrice, sellMount } from '../../game/world/mounts.ts';
import { monsterOf } from '../../game/world/npcs.ts';
import type { World } from '../../game/world/types.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { cue } from '../sound.ts';
import { MountCards } from '../world/MountCards.tsx';
import type { Act } from './TownScreen.tsx';

const ROLES = {
  riding: 'Riding mount: carries gear, stays out of fights',
  war: 'War mount: fights beside its rider in overland fights',
  pack: 'Pack beast: takes an NPC slot and goes underground',
} as const;

/** The market's mounts (docs/rules-adaptation.md, Mounts): buy, and sell back. */
export function StableTab(props: { world: World; act: Act }) {
  const w = props.world;
  return (
    <>
      <section class="panel" aria-label="Mounts for sale">
        <h2>Mounts for sale</h2>
        <p class="hint">
          Mounts carry gear and help the party slip away, but don't travel faster. They wait at a
          dungeon's entrance.
        </p>
        <ul class="tavern-list">
          {data.content.mountRules.mounts.map((t) => (
            <li key={t.id}>
              <span>
                <strong>{monsterOf(data, t.monster).name}</strong> · {ROLES[t.role]} ·{' '}
                {t.role === 'pack'
                  ? `carries ${t.loadUnridden}`
                  : `carries ${t.loadRidden} ridden, ${t.loadUnridden} unridden`}
                {t.role !== 'pack' && !t.riderSizes.includes('standard') && ' · small riders only'}
              </span>{' '}
              <button
                type="button"
                onClick={() => props.act(() => cue(buyMount(w, data, t.id), 'coin'))}
              >
                Buy ({crowns(mountPrice(w, data, t.id))})
              </button>
            </li>
          ))}
        </ul>
      </section>
      <MountCards
        world={w}
        label="The party's mounts"
        heading={<h2>The party's mounts</h2>}
        empty="The party has no animals yet."
        parting={(a, run) => (
          <button
            type="button"
            aria-label={`Sell ${a.name} (${crowns(mountSellPrice(w, data, a.type))})`}
            onClick={() => run(() => sellMount(w, data, a.id))}
          >
            Sell ({crowns(mountSellPrice(w, data, a.type))})
          </button>
        )}
        // The cards say why something was refused, so the town's own message only clears.
        onChange={() => props.act(() => ({ ok: true }))}
      />
    </>
  );
}
