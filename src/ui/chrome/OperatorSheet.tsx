import type { ComponentChildren } from 'preact';
import type { Attribute } from '../../data/schemas/index.ts';
import type { FittedMod, Operator, OperatorItem } from '../../data/schemas/cwn/index.ts';
import type { CyberState } from '../../game/cwn/cyber.ts';
import type { OperatorNumbers } from '../../game/cwn/numbers.ts';
import { operatorSheet, type DroneSheet } from '../../game/cwn/sheet.ts';
import type { VehicleStats } from '../../game/cwn/vehicles.ts';
import { vehicleLine } from './VehiclesStep.tsx';
import { CWN_ATTRIBUTES } from '../../rules/cwn/creation.ts';
import {
  backgroundName,
  chromeRules,
  cwn,
  dollars,
  edgeName,
  focusName,
  signed,
  skillName,
} from './data.ts';
import { inventoryText } from './EndSteps.tsx';
import { modSuffix } from '../../render/mod-view.ts';
import { operatorLook, type OperatorLook } from '../../render/pixel/operator.ts';
import { OperatorPortrait } from './OperatorPortrait.tsx';

/** What a sheet shows, from a finished operator or the builder's preview. */
export interface SheetView {
  portrait?: OperatorLook;
  name: string;
  background: string | null;
  /** Made with magic on. */
  magic?: boolean;
  scores: Record<Attribute, number> | null;
  modifiers: Record<Attribute, number> | null;
  skills: Readonly<Record<string, number>>;
  edges: readonly string[];
  foci: readonly { id: string; level: number }[];
  hp: string;
  numbers: OperatorNumbers | null;
  worn: string | null;
  inventory: readonly OperatorItem[];
  cash: number;
  /** Installed cyber ids, chrome syndromes, and what they come to. */
  cyberIds: readonly string[];
  /** The mods fitted to each system, in cyberIds' order. */
  cyberMods?: readonly (readonly FittedMod[] | undefined)[];
  syndromes: readonly string[];
  cyber: CyberState | null;
  /** Current Alienation, which may sit above what the cyber imposes. */
  alienation: number | null;
  /** Drones, with hit points left once saved. */
  drones: readonly (DroneSheet & { hp?: number; mods?: readonly FittedMod[] | undefined })[];
  /** Program Verbs and Subjects owned (4.3), if any. */
  programs?: readonly string[];
  /** A mage's spells known, and those prepared (6.1.3.1). */
  spells?: readonly string[];
  prepared?: readonly string[];
  /** A Graced's arts, and those gone dark for cyber (6.3.1, 6.3.2). */
  arts?: readonly string[];
  darkArts?: readonly string[];
  /** Vehicles, with hit points left once saved. */
  vehicles: readonly { stats: VehicleStats; hp?: number }[];
}

export function sheetOf(o: Operator): SheetView {
  const sheet = operatorSheet(cwn, chromeRules, o);
  return {
    name: o.name,
    portrait: operatorLook(cwn, o),
    magic: o.magic,
    background: o.background,
    scores: sheet.scores,
    modifiers: sheet.modifiers,
    skills: o.skills,
    edges: o.edges,
    foci: o.foci,
    hp: `${o.hp} / ${o.maxHp}`,
    numbers: sheet.numbers,
    worn: o.worn,
    inventory: o.inventory,
    cash: o.cash,
    cyberIds: o.cyber.map((c) => c.id),
    cyberMods: o.cyber.map((c) => c.mods),
    programs: o.programs.map((p) => p.id),
    spells: o.spells,
    prepared: o.prepared,
    arts: o.arts,
    darkArts: sheet.arts?.dark ?? [],
    syndromes: o.syndromes,
    cyber: sheet.cyber,
    alienation: o.alienation,
    drones: sheet.drones.map((d, i) => ({ ...d, mods: o.drones[i]?.mods })),
    vehicles: sheet.vehicles,
  };
}

export function OperatorSheet(props: {
  view: SheetView;
  children?: ComponentChildren;
  /** The gear, cyber, programs, and magic have tabs of their own (CharacterDialog.tsx). */
  tabbed?: boolean;
}) {
  const v = props.view;
  const n = v.numbers;
  const armor = cwn.armor.find((a) => a.id === v.worn)?.name ?? 'Ordinary clothes';
  return (
    <section class="sheet" aria-label="Operator sheet">
      {v.portrait ? (
        <div class="operator-heading">
          <OperatorPortrait look={v.portrait} />
          <div>
            <h2>{v.name}</h2>
            <p>
              {backgroundName(v.background)} · HP {v.hp}
            </p>
          </div>
        </div>
      ) : (
        <h2>{v.name || 'New operator'}</h2>
      )}
      {props.children}
      {!v.portrait && v.background && <p>{backgroundName(v.background)}</p>}
      {v.magic && <p>Made with magic</p>}
      {v.scores && v.modifiers && (
        <table class="attributes">
          <tbody>
            {CWN_ATTRIBUTES.map((a) => (
              <tr key={a}>
                <th>{a.toUpperCase()}</th>
                <td>{v.scores?.[a]}</td>
                <td>{signed(v.modifiers?.[a] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!v.portrait && <p>HP {v.hp}</p>}
      {n && (
        <>
          <p>
            Attack bonus {signed(n.attackBonus)} · AC {n.rangedAc} ranged / {n.meleeAc} melee (
            {armor}) · Soak {n.soak} · Trauma Target {n.traumaTarget}
          </p>
          <p>
            Saves: Physical {n.saves.physical}+ · Evasion {n.saves.evasion}+ · Mental{' '}
            {n.saves.mental}+ · Luck {n.saves.luck}+
          </p>
          {(n.vehicleBudget > 0 || n.droneBudget > 0) && (
            <p class="hint">
              Focus gear budgets (spent once vehicles and drones arrive):
              {n.vehicleBudget > 0 ? ` vehicles ${dollars(n.vehicleBudget)}` : ''}
              {n.droneBudget > 0 ? ` drones ${dollars(n.droneBudget)}` : ''}
            </p>
          )}
        </>
      )}
      <p>
        Skills:{' '}
        {Object.entries(v.skills)
          .map(([s, l]) => `${skillName(s)}-${l}`)
          .join(', ') || 'none yet'}
      </p>
      <p>Edges: {v.edges.map(edgeName).join(', ') || 'none yet'}</p>
      <p>Foci: {v.foci.map((f) => `${focusName(f.id)}-${f.level}`).join(', ') || 'none yet'}</p>
      {!props.tabbed && (
        <p>
          Gear: {inventoryText(v.inventory) || 'none'} · {dollars(v.cash)}
        </p>
      )}
      {!props.tabbed && v.cyberIds.length > 0 && (
        <p>
          Cyber:{' '}
          {v.cyberIds
            .map((id, i) => {
              const name = cwn.cyberware.find((c) => c.id === id)?.name ?? id;
              return name + modSuffix(cwn, 'cyber', v.cyberMods?.[i]);
            })
            .join(', ')}
        </p>
      )}
      {!props.tabbed && v.programs && v.programs.length > 0 && (
        <p>
          Programs:{' '}
          {v.programs
            .map(
              (id) =>
                [...cwn['program-verbs'], ...cwn['program-subjects']].find((p) => p.id === id)
                  ?.name ?? id,
            )
            .join(', ')}
        </p>
      )}
      {!props.tabbed && v.spells && v.spells.length > 0 && (
        <p>
          Spells:{' '}
          {v.spells
            .map((id) => {
              const name = cwn.spells.find((s) => s.id === id)?.name ?? id;
              return v.prepared?.includes(id) ? `${name} (prepared)` : name;
            })
            .join(', ')}
        </p>
      )}
      {!props.tabbed && v.arts && v.arts.length > 0 && (
        <p>
          Arts:{' '}
          {v.arts
            .map((id) => {
              const name = cwn['graced-arts'].find((a) => a.id === id)?.name ?? id;
              return v.darkArts?.includes(id) ? `${name} (dark)` : name;
            })
            .join(', ')}
        </p>
      )}
      {v.cyber && (
        <p>
          System Strain {v.cyber.strain} of {v.cyber.strainMax} permanent · Alienation{' '}
          {v.alienation ?? v.cyber.alienation} of {v.cyber.alienationMax}
          {v.cyber.ignoresFirstShock ? ' · ignores the first Shock each round' : ''}
          {v.cyber.blocksGunfire ? ' · can shield a friend from gunfire' : ''}
        </p>
      )}
      {v.drones.map((d, i) => (
        <p key={i}>
          Drone: {d.stats.name}
          {modSuffix(cwn, 'drone', d.mods)} · AC {d.stats.ac} · HP {d.hp ?? d.stats.hp}/{d.stats.hp}{' '}
          · Move {d.stats.move?.meters}m {d.stats.move?.mode}
          {d.canPilot
            ? ` · piloted attack ${signed(d.pilotedAttack ?? 0)}`
            : ' · needs Drive-0 to fly'}
          {d.autonomousAttack !== null ? ` · autonomous ${signed(d.autonomousAttack)}` : ''}
        </p>
      ))}
      {v.vehicles.map((x, i) => (
        <p key={i}>
          Vehicle: {x.stats.name} · {vehicleLine(x.stats)}
          {x.hp !== undefined && ` · ${x.hp === 0 ? 'disabled' : `HP left ${x.hp}`}`}
        </p>
      ))}
      {!props.tabbed && v.syndromes.length > 0 && (
        <p>
          Chrome syndromes:{' '}
          {v.syndromes
            .map((id) => cwn['chrome-syndromes'].find((s) => s.id === id)?.name ?? id)
            .join(', ')}
        </p>
      )}
    </section>
  );
}
