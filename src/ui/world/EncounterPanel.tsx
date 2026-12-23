import { useState } from 'preact/hooks';
import { useThreat } from './useThreat.ts';
import { bluff, giveCountersign, presentAuthority } from '../../game/world/orders.ts';
import { acceptBeast, beastRefusal, handlers } from '../../game/world/beasts.ts';
import { acceptOffer, bribePrice, canParley, parley } from '../../game/world/parley.ts';
import { bestSpeaker, type Speech } from '../../game/world/speech.ts';
import { VANISH, vanish } from '../../game/world/sorcery.ts';
import { drink } from '../../game/world/potions.ts';
import { potionView, usable } from '../../render/potion-view.ts';
import { castersOf } from '../../game/world/waygates.ts';
import type { TownResult } from '../../game/world/services.ts';
import type { World } from '../../game/world/types.ts';
import type { ComponentChildren } from 'preact';
import { overlandPortraits } from '../../render/encounter-portrait.ts';
import { beastOfferText, knownFoes } from '../../render/bestiary-view.ts';
import { orderChoices } from '../../render/setting-view.ts';
import { crowns } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { EncounterSorcery } from './EncounterSorcery.tsx';
import { KnownFoes } from './KnownFoes.tsx';
import { TameMount } from './TameMount.tsx';

function EncounterLead({ portraits, text }: { portraits: string[]; text: string }) {
  const [index, setIndex] = useState(0);
  const portrait = portraits[index];
  return (
    <div class={portrait ? 'encounter-illustrated' : undefined}>
      {portrait && (
        <img
          key={portrait}
          src={`${import.meta.env.BASE_URL}art/${portrait}.png`}
          width={96}
          height={96}
          alt=""
          onError={() => setIndex(index + 1)}
        />
      )}
      <p aria-live="polite">{text}</p>
    </div>
  );
}

/**
 * A pending encounter: fight, leave, or parley once (docs/rules-adaptation.md, Parley); a bound
 * group's standing order can also be ended or bluffed (Standing orders).
 */
export function EncounterPanel(props: {
  world: World;
  tools: ComponentChildren;
  behind?: number;
  onFight: () => void;
  onLeave: () => void;
  onChange: () => void;
}) {
  const w = props.world;
  const e = w.encounter;
  const keepers = handlers(w, data);
  const [handler, setHandler] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const threat = useThreat(w);
  if (!e) return null;
  const portraits = w.dungeon ? [] : overlandPortraits(data, e.enemies);
  const lead = props.behind
    ? `${e.text} (${props.behind} of ${e.enemies.flat().length} out of view.)`
    : e.text;
  const order = orderChoices(w, data);
  // Each kind of speech goes to whoever in the party is best at it.
  const speaker = (speech: Speech) => bestSpeaker(w, data, speech);
  const who = (speech: Speech) => {
    const m = speaker(speech);
    return m ? ` (${m.character.name})` : '';
  };
  const keeper = keepers.find((m) => m.id === handler) ?? keepers[0];
  const refusal = e.beast ? beastRefusal(w, data) : null;
  const run = (action: () => TownResult) => {
    const r = action();
    setMessage(r.ok ? null : r.reason);
    props.onChange();
  };
  return (
    <section class="panel encounter" aria-label="Encounter">
      <div class="encounter-body" tabIndex={0}>
        <h2>Encounter</h2>
        <EncounterLead key={portraits.join(',')} portraits={portraits} text={lead} />
        <KnownFoes foes={knownFoes(w, data, e.enemies)} />
        <p class="hint threat" aria-live="polite">
          {threat ?? 'Weighing the odds…'}
        </p>
        <div class="encounter-options">
          {e.hostile &&
            !e.spotted &&
            castersOf(w, VANISH).map((m) => (
              <button key={m.id} type="button" onClick={() => run(() => vanish(w, data, m.id))}>
                {m.character.name}: turn the party invisible and slip away
              </button>
            ))}
          {/* In an encounter only a Shadow Draught can be used, and only before being spotted. */}
          {usable(potionView(w, data)).map((l) => (
            <button
              key={`${l.holder.id}/${l.potion.id}`}
              type="button"
              onClick={() => run(() => drink(w, data, l.holder.id, l.potion.id, l.holder.id))}
            >
              {l.holder.name}: pass round a {l.potion.name} and slip away
            </button>
          ))}
          {e.offer && (
            <button type="button" onClick={() => run(() => acceptOffer(w, data))}>
              Take them on
            </button>
          )}
        </div>
        {e.beast && refusal && <p class="hint">{refusal}</p>}
        {e.beast && !refusal && keeper && (
          <div class="beast" role="group" aria-label="Beast">
            <p class="hint">{beastOfferText(w, data)}</p>
            <label>
              Handler{' '}
              <select
                value={keeper.id}
                onChange={(ev) => setHandler((ev.target as HTMLSelectElement).value)}
              >
                {keepers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.character.name}
                  </option>
                ))}
              </select>
            </label>{' '}
            <button type="button" onClick={() => run(() => acceptBeast(w, data, keeper.id))}>
              Win it over
            </button>
          </div>
        )}
        {e.beast && <TameMount world={w} run={run} />}
        {order && (
          <div class="parley" role="group" aria-label="Standing order">
            <p class="hint">Standing order: {order.name}</p>
            {order.countersign && (
              <button type="button" onClick={() => run(() => giveCountersign(w, data))}>
                Give the countersign
              </button>
            )}
            {order.authority && (
              <button type="button" onClick={() => run(() => presentAuthority(w, data))}>
                Show {order.authority}
              </button>
            )}
            {order.bluff && (
              <button
                type="button"
                onClick={() => run(() => bluff(w, data, speaker('bluff')?.id ?? ''))}
              >
                Bluff{who('bluff')}
              </button>
            )}
          </div>
        )}
        <EncounterSorcery world={w} run={run} />
        {canParley(w, data) && (
          <div class="parley" role="group" aria-label="Parley">
            <button
              type="button"
              onClick={() => run(() => parley(w, data, 'talk', speaker('talk')?.id ?? null))}
            >
              Talk{who('talk')}
            </button>
            <button
              type="button"
              onClick={() =>
                run(() => parley(w, data, 'intimidate', speaker('intimidate')?.id ?? null))
              }
            >
              Intimidate{who('intimidate')}
            </button>
            <button type="button" onClick={() => run(() => parley(w, data, 'bribe', null))}>
              Bribe ({crowns(bribePrice(w, data))})
            </button>
          </div>
        )}
        <div aria-live="polite">{message && <p class="hint">{message}</p>}</div>
      </div>
      <div class="actions encounter-choice">
        <button type="button" class="create" onClick={props.onFight}>
          {e.hostile ? 'Fight' : 'Attack them'}
        </button>
        {(!e.hostile || e.spotted) && (
          <button type="button" onClick={props.onLeave}>
            {e.hostile ? 'Slip away' : 'Let them pass'}
          </button>
        )}

        {props.tools}
      </div>
    </section>
  );
}
