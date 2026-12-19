// The rig's passengers in words (docs/rules-adaptation.md, Chrome Wastes: Passengers, Rescues, Hired
// guards): where each is bound, what putting them off costs, and the captives in the journal.
import type { JobObjective, Passenger, WastesWorld } from '../data/schemas/cwn/index.ts';
import { jobOf, placeOf, type JobPlace } from '../game/cwn/jobs/content.ts';
import { captiveOf, homeOf } from '../game/cwn/wastes/captives.ts';
import { guardType } from '../game/cwn/wastes/guards.ts';
import { statLine } from '../game/cwn/wastes/passengers.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { hexKey, type Hex } from '../rules/hex.ts';

/** "Old Transit Hub · The City Edge (12,7)". */
export const placeText = ({ map, site }: JobPlace): string =>
  `${site.name} · ${map.name} (${hexKey(site)})`;

/** A place's hex to set course for, or null on another map or where the rig stands. */
export const courseTo = (w: WastesWorld, p: JobPlace | null): Hex | null =>
  p && p.map.id === w.map && hexKey(p.site) !== hexKey(w.position)
    ? { col: p.site.col, row: p.site.row }
    : null;

export interface PassengerNote {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  /** "Escorted to Saltlick · The Deep Wastes (24,12)", or a guard's job and wage. */
  bound: string;
  /** What the button that puts them off says it does. */
  warning: string;
}

type Escort = Extract<JobObjective, { kind: 'escort' }>;

/** The button that frees a seat for a freed captive: a guard is dismissed, anyone else put off. */
export const makeRoomLabel = (p: Pick<Passenger, 'kind'>): string =>
  p.kind === 'guard' ? 'Dismiss to make room' : 'Put off to make room';

export function passengerNote(ctx: WastesContext, p: Passenger): PassengerNote {
  const { id, name, hp } = p;
  const note = (bound: string, warning: string): PassengerNote => ({
    id,
    name,
    hp,
    maxHp: statLine(ctx, p).hp,
    bound,
    warning,
  });
  if (p.kind === 'guard')
    return note(
      `${guardType(ctx, p).name}, $${p.wage} a day`,
      'Dismiss them, with nothing back for today’s wage',
    );
  if (p.kind === 'captive')
    return note(
      `Rescued, bound for ${placeText(homeOf(ctx, captiveOf(ctx, p.source)))}`,
      'Leave them here',
    );
  const job = jobOf(ctx.jobs, p.source);
  // Content checks make an escort's job start with the escort step.
  const { to } = job.objectives[0] as Escort;
  return note(
    `Escorted to ${placeText(placeOf(ctx.content, to))}`,
    `Put them off, and fail ${job.name} for good`,
  );
}

export interface CaptiveNote {
  id: string;
  name: string;
  text: string;
  where: string;
  course: Hex | null;
}

/** The freed captives aboard, as the journal lists them: what their people pay, and where. */
export const captiveNotes = (ctx: WastesContext, w: WastesWorld): CaptiveNote[] =>
  w.passengers
    .filter((p) => p.kind === 'captive')
    .map((p) => {
      const c = captiveOf(ctx, p.source);
      const home = homeOf(ctx, c);
      return {
        id: p.id,
        name: p.name,
        text: `Bring them home for ${c.bullets} bullets, ${c.scrap} scrap, and ${c.xp} XP each.`,
        where: placeText(home),
        course: courseTo(w, home),
      };
    });
