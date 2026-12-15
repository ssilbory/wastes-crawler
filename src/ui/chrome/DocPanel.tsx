import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { bedRest, therapy, treatFrailty, treatInfection } from '../../game/cwn/wastes/clinic.ts';
import {
  cyberShelf,
  docHere,
  install,
  quote,
  removeCyber,
  sellImplant,
} from '../../game/cwn/wastes/doc.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { modSuffix } from '../../render/mod-view.ts';
import { CyberMods } from './CyberMods.tsx';
import { dollars } from './data.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * A street doc (CWN 3.6.1, 3.6.2, 3.6.8.1, 2.5.1): the week's cyber and the crew's spare
 * implants to install, cyber to take out, Frailty to treat, and therapy for Alienation.
 */
export function DocPanel(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  const doc = docHere(ctx, world);
  const [patientId, setPatient] = useState(world.crew[0]?.id ?? '');
  const [syndrome, setSyndrome] = useState('');
  if (!doc) return null;
  const patient = world.crew.find((o) => o.id === patientId) ?? world.crew[0];
  if (!patient) return null;
  const pay = 'scrap';
  const taken = syndrome ? [syndrome] : [];
  const name = (id: string) => ctx.data.cyberware.find((s) => s.id === id)?.name ?? id;
  const line = (id: string, carried: boolean) => {
    const q = quote(ctx, world, id, carried, patient.background);
    return `${name(id)} · ${carried ? '' : `${dollars(q.price)} + `}${dollars(q.fee)} surgery · difficulty ${q.difficulty} · ${q.days} days`;
  };
  const frail = world.frail.find((f) => f.id === patient.id);
  return (
    <section class="sheet" aria-label="Street doc">
      <h2>{doc.name}, street doc</h2>
      <p class="hint">
        Skill +{doc.skill}, tools {doc.tools >= 0 ? '+' : ''}
        {doc.tools}. Paid in scrap; the crew waits out the recovery here.
      </p>
      <label>
        Patient{' '}
        <select
          aria-label="Patient"
          value={patient.id}
          onChange={(e) => setPatient((e.target as HTMLSelectElement).value)}
        >
          {world.crew.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>{' '}
      <label>
        With chrome syndrome{' '}
        <select
          aria-label="Chrome syndrome"
          value={syndrome}
          onChange={(e) => setSyndrome((e.target as HTMLSelectElement).value)}
        >
          <option value="">none</option>
          {ctx.data['chrome-syndromes']
            .filter((s) => !patient.syndromes.includes(s.id))
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} (+{s.maxBonus} max Alienation)
              </option>
            ))}
        </select>
      </label>
      <p>
        Alienation {patient.alienation}
        {frail ? ' · Frail' : ''}
        {world.infected.includes(patient.id) ? ' · Infected' : ''}
      </p>
      <div class="actions">
        {world.infected.includes(patient.id) && (
          <button
            type="button"
            onClick={() => play((w) => treatInfection(ctx, w, patient.id, pay))}
          >
            Burn out {patient.name}'s infection
          </button>
        )}
        {frail && !frail.tried && (
          <button
            type="button"
            onClick={() => play((w, rng) => treatFrailty(ctx, w, rng, patient.id, pay))}
          >
            Treat {patient.name}'s Frailty
          </button>
        )}
        {world.frail.length > 0 && (
          <button type="button" onClick={() => play((w, rng) => bedRest(ctx, w, rng))}>
            A week of bed rest
          </button>
        )}
        <button
          type="button"
          onClick={() => play((w, rng) => therapy(ctx, w, rng, patient.id, pay))}
        >
          A week of therapy
        </button>
      </div>
      <h3>{patient.name}'s cyber</h3>
      <ul>
        {patient.cyber.map((c) => (
          <li key={c.id}>
            {name(c.id)}
            {modSuffix(ctx.data, 'cyber', c.mods)}
            {c.complication ? ` (${c.complication})` : ''}
            {world.cyberCare[`${patient.id}:${c.id}`]?.malfunction ? ' · malfunctioning' : ''}{' '}
            <button
              type="button"
              aria-label={`Remove ${name(c.id)}`}
              onClick={() => play((w, rng) => removeCyber(ctx, w, rng, patient.id, c.id, pay))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <CyberMods ctx={ctx} world={world} play={play} patient={patient} />
      <h3>On the shelf</h3>
      <ul>
        {cyberShelf(ctx, world).map((s) => (
          <li key={s.id}>
            {line(s.id, false)}{' '}
            <button
              type="button"
              aria-label={`Install ${s.name}`}
              onClick={() =>
                play((w, rng) => install(ctx, w, rng, patient.id, s.id, false, taken, pay))
              }
            >
              Install
            </button>
          </li>
        ))}
      </ul>
      {world.stash.implants.length > 0 && (
        <>
          <h3>Carried implants</h3>
          <ul>
            {world.stash.implants.map((imp, i) => (
              <li key={`${imp.id}-${i}`}>
                {line(imp.id, true)}{' '}
                <button
                  type="button"
                  onClick={() =>
                    play((w, rng) => install(ctx, w, rng, patient.id, imp.id, true, taken, pay))
                  }
                >
                  Install
                </button>{' '}
                <button type="button" onClick={() => play((w) => sellImplant(ctx, w, imp.id, pay))}>
                  Sell
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
