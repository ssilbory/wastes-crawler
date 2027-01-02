// The rows of the fantasy windows that hold a list: quests, major projects, Workings, and factions
// (docs/rules-adaptation.md). Each has its one line, and what it says in full. Pure.
import type { GameData } from '../game/character/context.ts';
import type { Service } from '../game/world/institution-projects.ts';
import type { World } from '../game/world/types.ts';
import { questOf } from '../game/world/quests.ts';
import { hexKey, type Hex } from '../rules/hex.ts';
import type { FactionView } from './faction-view.ts';
import { serviceText } from './project-effect-text.ts';
import type { ProjectsView, ProjectView } from './project-view.ts';
import { captiveEscorts, questDeadline, questStatus, questTarget } from './quest-view.ts';
import type { WorkingOffer, WorkingsView } from './working-view.ts';

export interface WindowRow {
  key: string;
  name: string;
  line: string;
}

/** The quests under way or ready to hand in, by id. */
export const openQuests = (w: World): string[] => open(w).map(([id]) => id);

const open = (w: World) =>
  Object.entries(w.quests).filter(([, q]) => q.status === 'active' || q.status === 'ready');

export interface QuestRow extends WindowRow {
  status: string;
  /** Where to set course for, or null when that isn't elsewhere on this map. */
  course: Hex | null;
  /** The quest it can be given up as; null for a freed captive on their way home. */
  drops: string | null;
}

/** The open quests, then the freed captives being taken home (Sam's call). */
export function questRows(w: World, data: GameData): QuestRow[] {
  // Only on the hex map, with nothing to settle first.
  const steering = !w.dungeon && !w.encounter && !w.coach;
  const course = (to: Hex | null) =>
    steering && to && hexKey(to) !== hexKey(w.position) ? to : null;
  return [
    ...open(w).map(([id, q]) => {
      const { name } = questOf(data, id);
      const about =
        q.status === 'ready'
          ? 'ready to hand in'
          : (questDeadline(w, data, id)?.toLowerCase() ?? 'under way');
      return {
        key: id,
        name,
        line: `${name} · ${about}`,
        status: questStatus(w, data, id),
        course: course(questTarget(w, data, id)),
        drops: id,
      };
    }),
    ...captiveEscorts(w, data).map((e) => ({
      key: `escort-${e.id}`,
      name: e.name,
      line: `${e.name} · freed captive`,
      status: e.status,
      course: course(e.target),
      drops: null,
    })),
  ];
}

export interface ProjectRow extends WindowRow {
  project: ProjectView | null;
  /** An institution to found here, with what it opens; null for a project. */
  found: { service: Service; opens: string } | null;
}

/** The projects still open, what can be founded here, then the projects done. */
export function projectRows(view: ProjectsView, data: GameData): ProjectRow[] {
  const rows = (done: boolean) =>
    view.projects
      .filter((p) => p.done === done)
      .map((p) => ({
        key: p.id,
        name: p.name,
        line: `${p.name} · ${done ? 'done' : `${p.renown} of ${p.difficulty} Renown`}`,
        project: p,
        found: null,
      }));
  return [
    ...rows(false),
    ...view.foundable.map((f) => ({
      key: `found-${f.service}`,
      name: `Found ${f.name}`,
      line: `Found ${f.name}`,
      project: null,
      found: { service: f.service, opens: serviceText(data, f.service) },
    })),
    ...rows(true),
  ];
}

export interface WorkingRow extends WindowRow {
  /** A Working the party could begin here; null for one it has begun. */
  offer: WorkingOffer | null;
}

/** The Workings under way or standing, then those the party could begin here. */
export function workingRows(view: WorkingsView): WorkingRow[] {
  return [
    ...view.standing.map((s, i) => {
      const at = `${s.name}, ${s.town}`;
      const halted = s.halted ? ` (halted: ${s.halted})` : '';
      const how = s.daysLeft === null ? 'stands' : `${s.lead}, ${s.daysLeft} days left${halted}`;
      return { key: `begun-${i}`, name: at, line: `${at}: ${how}`, offer: null };
    }),
    ...view.offers.map((o) => ({
      key: o.id,
      name: o.name,
      line: `${o.name} · ${o.degree}, ${o.difficulty} points`,
      offer: o,
    })),
  ];
}

export interface FactionRow extends WindowRow {
  text: string[];
}

/** Each faction's standing in its line; then who they are, their goal, and where they hold. */
export const factionRows = (views: readonly FactionView[]): FactionRow[] =>
  views.map((v) => ({
    key: v.id,
    name: v.name,
    line: `${v.name} · ${v.standing}`,
    text: [
      v.standing,
      v.text,
      v.goal ?? '',
      ...v.places.map((p) => `${p.name}: ${p.holdings.join(', ')}`),
    ],
  }));
