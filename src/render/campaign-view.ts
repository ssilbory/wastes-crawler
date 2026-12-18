// What the Chrome Wastes town and crew pages have to show: the tabs each has and which have
// something waiting, the crew's rows, and the status bar's crew and vehicles. Pure.
import type { Guard, Operator, Rider, WastesWorld } from '../data/schemas/cwn/index.ts';
import { isGraced } from '../game/cwn/graced.ts';
import { cannotHandIn, jobBoard, jobGiversHere } from '../game/cwn/jobs/board.ts';
import { isMage } from '../game/cwn/magic.ts';
import { isSummoner } from '../game/cwn/summoning.ts';
import { frailtyPhysicians } from '../game/cwn/wastes/clinic.ts';
import { docHere } from '../game/cwn/wastes/doc.ts';
import { crewGear } from '../game/cwn/wastes/modded-gear.ts';
import { guardsForHire } from '../game/cwn/wastes/guards.ts';
import { leadsForSale } from '../game/cwn/wastes/hideouts.ts';
import { guardsOf, onFoot, pack, packs, present } from '../game/cwn/wastes/party.ts';
import { statLine } from '../game/cwn/wastes/passengers.ts';
import { siteHere } from '../game/cwn/wastes/sites.ts';
import { rigStats, type WastesContext } from '../game/cwn/wastes/world.ts';
import { hasLevelChoices } from './level-progress.ts';
import { upkeepView } from './mod-view.ts';
import { guardLine } from './guard-view.ts';
import { passengerNote } from './passenger-view.ts';
import { placeTag } from './split-view.ts';

export type TownTab = 'town' | 'jobs' | 'trade' | 'doc' | 'guards' | 'leads' | 'recruit';
export type CrewTab = 'crew' | 'magic' | 'hacking' | 'rig' | 'garage' | 'drones' | 'upkeep';

export interface PageTab<K extends string> {
  key: K;
  label: string;
  /** What waits there, for the dot on the tab; null for nothing. */
  due: string | null;
}

/** The tabs of the town page: only what's on offer here. */
export function townTabs(ctx: WastesContext, w: WastesWorld, joiners: number): PageTab<TownTab>[] {
  const tabs: PageTab<TownTab>[] = [];
  const givers = jobGiversHere(ctx, w);
  const payable = givers.some((g) =>
    jobBoard(ctx, w, g.id).some((job) => cannotHandIn(ctx, w, job.id) === null),
  );
  const here = present(w).map((o) => o.id);
  const sick =
    w.infected.some((id) => here.includes(id)) ||
    w.frail.some((f) => !f.tried && here.includes(f.id));
  if (givers.length > 0)
    tabs.push({ key: 'jobs', label: 'Jobs', due: payable ? 'pay to collect' : null });
  if (siteHere(ctx, w)?.services.trade) tabs.push({ key: 'trade', label: 'Trade', due: null });
  if (docHere(ctx, w))
    tabs.push({ key: 'doc', label: 'Doc', due: sick ? 'someone to treat' : null });
  if (guardsForHire(ctx, w).length > 0) tabs.push({ key: 'guards', label: 'Guards', due: null });
  if (leadsForSale(ctx, w).length > 0) tabs.push({ key: 'leads', label: 'Camp leads', due: null });
  if (joiners > 0) tabs.push({ key: 'recruit', label: 'Recruit', due: null });
  return tabs;
}

export const strainedOf = (w: WastesWorld): Operator[] =>
  present(w).filter((o) => (w.strain[o.id] ?? 0) > 0 || w.infected.includes(o.id));

/** Who the Magic tab is about: whoever casts, calls spirits, has arts, or is strained. */
export const magicCrew = (w: WastesWorld): Operator[] => {
  const strained = strainedOf(w);
  return present(w).filter(
    (o) => isMage(o) || isSummoner(o) || isGraced(o) || strained.includes(o),
  );
};

/** Who the Hacking tab is about: anyone with a deck or programs, and everyone at a codesmith. */
export const hackCrew = (ctx: WastesContext, w: WastesWorld): Operator[] => {
  const codesmith = siteHere(ctx, w)?.services.codesmith === true;
  return present(w).filter(
    (o) => codesmith || o.programs.length > 0 || o.inventory.some((i) => i.kind === 'deck'),
  );
};

/** The tabs of the crew page: only those with something in them. */
export function crewTabs(ctx: WastesContext, w: WastesWorld): PageTab<CrewTab>[] {
  const { magic, paydata } = pack(w);
  // With either group: the tab says what is out of reach.
  const holds = (of: 'magic' | 'grimoires' | 'paydata') => packs(w).some((p) => p[of].length > 0);
  const services = siteHere(ctx, w)?.services;
  const { rows } = upkeepView(ctx, w);
  const tabs: PageTab<CrewTab>[] = [
    {
      key: 'crew',
      label: 'Crew',
      due: w.crew.some(hasLevelChoices)
        ? 'level ups'
        : w.frail.some((f) => !f.tried) && frailtyPhysicians(w).length > 0
          ? 'someone to treat'
          : null,
    },
  ];
  if (magicCrew(w).length > 0 || holds('magic') || holds('grimoires'))
    tabs.push({
      key: 'magic',
      label: 'Magic',
      due: magic.some((m) => !m.identified) ? 'something to identify' : null,
    });
  if (hackCrew(ctx, w).length > 0 || holds('paydata'))
    tabs.push({
      key: 'hacking',
      label: 'Hacking',
      due: paydata.length > 0 && (services?.trade || services?.credits) ? 'paydata to sell' : null,
    });
  tabs.push({ key: 'rig', label: 'Rig', due: null }, { key: 'garage', label: 'Garage', due: null });
  if (crewGear(ctx, w).some((g) => g.target.kind === 'drone'))
    tabs.push({ key: 'drones', label: 'Drones', due: null });
  if (rows.length > 0)
    tabs.push({
      key: 'upkeep',
      label: 'Upkeep',
      due: rows.some((r) => r.bad) ? 'a mod without upkeep' : null,
    });
  return tabs;
}

/** "3 skill points, 1 Focus pick": what an operator has to spend. */
export const toSpend = (o: Operator) =>
  `${o.skillPoints} skill points${o.pendingFoci > 0 ? `, ${o.pendingFoci} Focus pick` : ''}${o.pendingEdges > 0 ? ', an Edge pick' : ''}`;

const ails = (w: WastesWorld, id: string) => [
  ...(w.frail.some((f) => f.id === id) ? ['Frail'] : []),
  ...(w.infected.includes(id) ? ['Infected'] : []),
];

/** A row of the Crew tab. */
export type CrewRow = { key: string; name: string; line: string } & (
  | { kind: 'operator'; operator: Operator }
  | { kind: 'guard'; guard: Guard }
  | { kind: 'passenger'; passenger: Rider }
);

/** Everyone in the rig or away from it: the crew, then who rides along. */
export function crewRows(ctx: WastesContext, w: WastesWorld): CrewRow[] {
  const away = (id: string) => {
    const place = placeTag(w, id);
    return place ? [place] : [];
  };
  return [
    ...w.crew.map((o): CrewRow => {
      const parts = [
        `${o.name}, level ${o.level}`,
        `${o.hp}/${o.maxHp} HP`,
        ...ails(w, o.id),
        ...away(o.id),
        ...(hasLevelChoices(o) ? [toSpend(o)] : []),
      ];
      return { key: o.id, name: o.name, line: parts.join(' · '), kind: 'operator', operator: o };
    }),
    ...guardsOf(w).map((g): CrewRow => ({
      key: `guard-${g.id}`,
      name: g.name,
      line: guardLine(ctx, w, g),
      kind: 'guard',
      guard: g,
    })),
    ...w.passengers
      .filter((p): p is Rider => p.kind !== 'guard')
      .map((p): CrewRow => {
        const note = passengerNote(ctx, p);
        return {
          key: `passenger-${p.id}`,
          name: note.name,
          line: `${note.name}, passenger · ${note.hp}/${note.maxHp} HP`,
          kind: 'passenger',
          passenger: p,
        };
      }),
  ];
}

/** One of the crew on the status bar: "Rook 5/9 Frail". */
export interface HudMember {
  id: string;
  text: string;
  /** Below half their hit points, Frail, or Infected. */
  hurt: boolean;
  /** Where they are, when not with the group being played. */
  place: string | null;
}

export const hudCrew = (w: WastesWorld): HudMember[] =>
  w.crew.map((o) => {
    const ill = ails(w, o.id);
    const place = placeTag(w, o.id);
    return {
      id: o.id,
      text: [`${o.name} ${o.hp}/${o.maxHp}`, ...ill].join(' ') + (place ? `, ${place}` : ''),
      hurt: o.hp < o.maxHp / 2 || ill.length > 0,
      place,
    };
  });

/** The guards, for the crew popup: "Ash Vega 3/10, guard, at the rig". */
export const hudGuards = (ctx: WastesContext, w: WastesWorld): HudMember[] =>
  guardsOf(w).map((g) => {
    const maxHp = statLine(ctx, g).hp;
    const place = placeTag(w, g.id);
    return {
      id: g.id,
      text: `${g.name} ${g.hp}/${maxHp}, guard${place ? `, ${place}` : ''}`,
      hurt: g.hp < maxHp / 2,
      place,
    };
  });

/** The operators and then the guards: the crew popup, and the count on the button that opens it. */
export const hudEveryone = (ctx: WastesContext, w: WastesWorld): HudMember[] => [
  ...hudCrew(w),
  ...hudGuards(ctx, w),
];

/** "Crew 6, 2 hurt, 1 at the rig": the button in the place of names that don't fit. */
export function crewSummary(crew: readonly HudMember[]): string {
  const hurt = crew.filter((m) => m.hurt).length;
  const gone = crew.filter((m) => m.place);
  return `Crew ${crew.length}${hurt > 0 ? `, ${hurt} hurt` : ''}${gone[0] ? `, ${gone.length} ${gone[0].place}` : ''}`;
}

/** A card of the crew strip: its least width in rem, its height, and the gap between two, in px. */
const CARD = { wide: 10, high: 34, gap: 6 };
const PHONE_CARD = { wide: 7, high: 56, gap: 6 };
const STRIP_SHARE = 0.22;

/** Whether a card for each of the crew fits the strip along the bottom, a fifth of the window. */
export function stripFits(
  crew: number,
  strip: { width: number; window: number; rem: number; phone: boolean },
): boolean {
  const card = strip.phone ? PHONE_CARD : CARD;
  const across = Math.max(
    1,
    Math.floor((strip.width + card.gap) / (card.wide * strip.rem + card.gap)),
  );
  const rows = Math.max(1, Math.floor((strip.window * STRIP_SHARE) / (card.high + card.gap)));
  return crew <= across * rows;
}

/** The vehicles of the group being played on the status bar, each with its hit points. */
export const hudVehicles = (ctx: WastesContext, w: WastesWorld) => {
  if (onFoot(w)) return [];
  const maxHp = rigStats(ctx, w).hp;
  return [
    {
      id: 'rig',
      text: `Rig ${w.rig.hp}/${maxHp}`,
      hurt: w.rig.hp < maxHp / 2,
    },
  ];
};
