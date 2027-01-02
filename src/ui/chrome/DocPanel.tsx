import { useState } from 'preact/hooks';
import type { WastesDoc, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { bedRest, therapy, treatFrailty, treatInfection } from '../../game/cwn/wastes/clinic.ts';
import { install, removeCyber, sellImplant } from '../../game/cwn/wastes/doc.ts';
import { present } from '../../game/cwn/wastes/party.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { absentNote } from '../../render/split-view.ts';
import { docRows, type DocRow } from '../../render/service-rows.ts';
import type { Rng } from '../../rules/rng.ts';
import { CyberMods } from './CyberMods.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * A street doc (CWN 3.6.1, 3.6.2, 3.6.8.1, 2.5.1): the week's cyber and the crew's spare
 * implants to install, cyber to take out, Frailty to treat, and therapy for Alienation.
 */
export function DocPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  doc: WastesDoc;
  play: Play;
}) {
  const { ctx, world, play, doc } = props;
  const here = present(world);
  const [patientId, setPatient] = useState(here[0]?.id ?? '');
  const [choice, setChoice] = useState({ patient: '', syndrome: '' });
  const patient = here.find((o) => o.id === patientId) ?? here[0];
  if (!patient) return null;
  const { id } = patient;
  const pay = 'scrap';
  // Chosen for one patient, until they have it.
  const syndrome =
    choice.patient === id && !patient.syndromes.includes(choice.syndrome) ? choice.syndrome : '';
  const taken = syndrome ? [syndrome] : [];
  const button = (label: string, name: string, fn: Parameters<Play>[0]) => (
    <button type="button" aria-label={name} onClick={() => play(fn)}>
      {label}
    </button>
  );
  const actions = ({ does, name }: DocRow) => {
    switch (does.kind) {
      case 'infection':
        return button(name, name, (w) => treatInfection(ctx, w, id, pay));
      case 'frailty':
        return button(name, name, (w, rng) => treatFrailty(ctx, w, rng, id, pay));
      case 'rest':
        return button(name, name, (w, rng) => bedRest(ctx, w, rng));
      case 'therapy':
        return button(name, name, (w, rng) => therapy(ctx, w, rng, id, pay));
      case 'remove':
        return button('Remove', `Remove ${does.system}`, (w, rng) =>
          removeCyber(ctx, w, rng, id, does.id, pay),
        );
      case 'install':
      case 'carried': {
        const carried = does.kind === 'carried';
        return (
          <>
            {button('Install', `Install ${does.system}`, (w, rng) =>
              install(ctx, w, rng, id, does.id, carried, taken, pay),
            )}
            {carried &&
              button('Sell', `Sell ${does.system}`, (w) => sellImplant(ctx, w, does.id, pay))}
          </>
        );
      }
    }
    return null;
  };
  const chosen = (
    <label>
      With chrome syndrome{' '}
      <select
        aria-label="Chrome syndrome"
        value={syndrome}
        onChange={(e) => setChoice({ patient: id, syndrome: e.currentTarget.value })}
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
  );
  return (
    <section class="panel wastes-panel" aria-label="Street doc">
      <h2 class="sr-only">{doc.name}, street doc</h2>
      <div class="wastes-panel-head">
        <label>
          <span>Patient</span>
          <select value={id} onChange={(e) => setPatient(e.currentTarget.value)}>
            {here.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ListDetail
        label={`${doc.name}'s services`}
        items={docRows(ctx, world, patient)}
        note={`${doc.name}: skill +${doc.skill}, tools ${doc.tools >= 0 ? '+' : ''}${doc.tools}. Paid in scrap; the crew waits out the recovery here. ${absentNote(world) ?? ''}`}
        text={(row) =>
          row.does.kind === 'mods' ? (
            <CyberMods ctx={ctx} world={world} play={play} patient={patient} />
          ) : (
            <>
              {lines(row.text)}
              {(row.does.kind === 'install' || row.does.kind === 'carried') && chosen}
            </>
          )
        }
        actions={actions}
      />
    </section>
  );
}
