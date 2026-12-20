// What a street doc can do for a patient, a row each, with what picking it does (vendor/cwn-srd/
// 2.5.1, 2.8.2, 3.6.1, 3.6.2, 3.6.8.1); a garage's rows are in garage-rows.ts. Pure.
import type { Cyberware, Operator, WastesWorld } from '../data/schemas/cwn/index.ts';
import { cyberShelf, quote } from '../game/cwn/wastes/doc.ts';
import { crewGear } from '../game/cwn/wastes/modded-gear.ts';
import { pack, present } from '../game/cwn/wastes/party.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { modSuffix } from './mod-view.ts';
import { dollars } from './money-text.ts';

export interface Row<Does> {
  key: string;
  name: string;
  line: string;
  text: string[];
  does: Does;
}

export type DocRow = Row<
  | { kind: 'infection' | 'frailty' | 'rest' | 'therapy' | 'mods' }
  | { kind: 'remove' | 'install' | 'carried'; id: string; system: string }
>;

/** A system's Strain and how well it's hidden, then what it does. */
export function cyberText(ctx: WastesContext, id: string): string[] {
  const s = ctx.data.cyberware.find((x) => x.id === id);
  return s ? [`System Strain ${s.strain} · seen by ${s.concealment}`, s.description] : [];
}

/** What the doc here can do for a patient, the most pressing first. */
export function docRows(ctx: WastesContext, w: WastesWorld, patient: Operator): DocRow[] {
  const care = (
    kind: 'infection' | 'frailty' | 'rest' | 'therapy',
    name: string,
    text: string,
  ) => ({
    key: kind,
    name,
    line: name,
    text: [text],
    does: { kind },
  });
  const frail = w.frail.find((f) => f.id === patient.id);
  const rows: DocRow[] = [];
  if (w.infected.includes(patient.id))
    rows.push(care('infection', `Burn out ${patient.name}'s infection`, 'Cures the infection.'));
  if (frail && !frail.tried)
    rows.push(
      care(
        'frailty',
        `Treat ${patient.name}'s Frailty`,
        'A physician gets one try at each patient.',
      ),
    );
  if (present(w).some((o) => w.frail.some((f) => f.id === o.id)))
    rows.push(
      care('rest', 'A week of bed rest', 'Cures everyone Frail who is here. The crew waits.'),
    );
  rows.push(
    care(
      'therapy',
      'A week of therapy',
      `Lowers ${patient.name}'s Alienation by one, from ${patient.alienation}. Installed cyber sets the least it can be.`,
    ),
  );
  const system = (id: string) => ctx.data.cyberware.find((s) => s.id === id);
  for (const c of patient.cyber) {
    const name = system(c.id)?.name ?? c.id;
    const fitted = modSuffix(ctx.data, 'cyber', c.mods);
    const broken = w.cyberCare[`${patient.id}:${c.id}`]?.malfunction ? ', malfunctioning' : '';
    rows.push({
      key: `remove-${c.id}`,
      name: name + fitted,
      line: `In ${patient.name}: ${name}${fitted}${broken}`,
      text: [
        ...(broken ? ['Malfunctioning.'] : []),
        ...(c.complication ? [`Complication: ${c.complication}.`] : []),
        ...cyberText(ctx, c.id),
      ],
      does: { kind: 'remove', id: c.id, system: name },
    });
  }
  if (crewGear(ctx, w).some((g) => g.target.kind === 'cyber' && g.place.owner === patient.id))
    rows.push({
      key: 'mods',
      name: 'Cyber mods',
      line: `Mod ${patient.name}'s cyber`,
      text: [],
      does: { kind: 'mods' },
    });
  const offer = (kind: 'install' | 'carried', { id, name }: Cyberware, key: string): DocRow => {
    const { price, fee, difficulty, days } = quote(
      ctx,
      w,
      id,
      kind === 'carried',
      patient.background,
    );
    const cost = `${price > 0 ? `${dollars(price)} + ` : ''}${dollars(fee)} surgery`;
    return {
      key,
      name,
      line: `${kind === 'carried' ? 'Carried' : 'Install'}: ${name} · ${dollars(price + fee)}`,
      text: [`${cost} · difficulty ${difficulty} · ${days} days`, ...cyberText(ctx, id)],
      does: { kind, id, system: name },
    };
  };
  const carried = pack(w).implants.flatMap((imp, i) => {
    const s = system(imp.id);
    return s ? [offer('carried', s, `carried-${s.id}-${i}`)] : [];
  });
  return [
    ...rows,
    ...carried,
    ...cyberShelf(ctx, w).map((s) => offer('install', s, `install-${s.id}`)),
  ];
}
