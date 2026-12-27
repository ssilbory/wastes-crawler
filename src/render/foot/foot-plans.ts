// What the foes mean to do, as a fight on foot shows it (Sam's calls, docs/rules-adaptation.md,
// Chrome Wastes: Foe plans and Foe roles): a tag by each foe's plate, and the panel's words. Pure.
import type { Intent } from '../../game/cwn/combat/foe-intents.ts';
import type { Plan } from '../../game/cwn/combat/foe-plans.ts';
import { roleOf } from '../../game/cwn/combat/roles.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import type { Beat, Shown } from './beats.ts';
import { capital } from './odds-text.ts';

export type PlanIcon =
  | 'shoot'
  | 'rush'
  | 'strike'
  | 'magic'
  | 'pin'
  | 'suppress'
  | 'reload'
  | 'move'
  | 'cover'
  | 'spoiled';

export interface PlanMark {
  icon: PlanIcon;
  /** "Shooting Mara", and where there's little room "Mara" alone, beside the icon. */
  tag: string;
  brief: string;
  /** In full, for the panel and screen readers. */
  words: string;
  /** Whom it is meant for, unless something has spoiled it. */
  target: string | null;
}

const plain = (icon: PlanIcon, tag: string, brief: string, words = tag): PlanMark => ({
  ...{ icon, tag, brief, words },
  target: null,
});

/** Null for a plan meant for someone who isn't there. `names` gives someone's plate name. */
function markOf(
  c: Combatant,
  i: Intent,
  all: readonly Combatant[],
  names: (c: Combatant) => string,
): PlanMark | null {
  if (i.kind === 'move') return plain('move', 'Moving in', 'Moving');
  if (i.kind === 'cover') return plain('cover', 'Taking cover', 'Cover');
  if (i.kind === 'reload')
    return plain('reload', 'Reloading', 'Reload', `Reloading ${c.weapons[i.weapon]?.name}`);
  if (i.kind === 'suppress')
    return plain(
      'suppress',
      `Raking ${i.band}`,
      capital(i.band),
      `Covering fire at ${i.band} range with ${c.weapons[i.weapon]?.name}`,
    );
  const t = all.find((x) => x.id === i.target);
  if (!t) return null;
  const at = (icon: PlanIcon, doing: string, more = ''): PlanMark => ({
    ...{ icon, tag: `${doing} ${names(t)}`, brief: names(t), target: t.id },
    words: `${doing} ${t.name}${more}`,
  });
  if (i.kind === 'shoot') return at('shoot', 'Shooting', ` with ${c.weapons[i.weapon]?.name}`);
  if (i.kind === 'pin') return at('pin', 'Pinning', ` with ${c.weapons[i.weapon]?.name}`);
  if (i.kind === 'rush') {
    const there = c.band === 'melee' && t.band === 'melee';
    return there ? at('strike', 'Striking') : at('rush', 'Rushing');
  }
  const { does } = i;
  if (does.kind === 'banish') return at('magic', 'Banishing');
  const spell = c.mage?.prepared.find((s) => s.id === does.spell)?.name;
  return { ...at('magic', 'Casting at'), words: `Casting ${spell} at ${t.name}` };
}

/** Every foe's tag, given everyone as they are shown. */
export function planMarks(
  plans: ReadonlyMap<string, Plan>,
  shown: readonly Combatant[],
  names: (c: Combatant) => string,
): Map<string, PlanMark> {
  return new Map(
    shown.flatMap((c): [string, PlanMark][] => {
      const plan = plans.get(c.id);
      if (!plan || c.status !== 'up') return [];
      const { intent, spoiled } = plan;
      const mark =
        spoiled === null
          ? markOf(c, intent, shown, names)
          : plain('spoiled', 'Rethinking', 'Unsure', `Rethinking: ${spoiled}`);
      return mark ? [[c.id, mark]] : [];
    }),
  );
}

/**
 * The plans at one beat of a turn being told, as the battle kept them: what whoever attacks is
 * doing, and what those still to act mean to do, unless a blow told so far has spoiled it, or the
 * crew had by the end of their orders (`meant`).
 */
export function plansThen(
  beat: Beat,
  shown: ReadonlyMap<string, Shown>,
  meant: ReadonlyMap<string, Plan>,
): Map<string, Plan> {
  const inMelee = [...shown].filter(([, s]) => s.side === 'party' && s.band === 'melee');
  const met = inMelee.some(([, s]) => s.status === 'up');
  const spoils = (i: Intent): string | null => {
    if (i.kind === 'suppress')
      return [...shown.values()].some(
        (s) => s.side === 'party' && s.status === 'up' && s.band === i.band,
      )
        ? null
        : 'no one is there now';
    const t = 'target' in i ? shown.get(i.target) : undefined;
    if (!t) return null;
    if (t.status !== 'up') return 'its target is down';
    const barred = t.band === 'far' || (t.band === 'close' && met);
    return i.kind === 'rush' && barred ? 'the way is barred' : null;
  };
  return new Map(
    Object.entries(beat.plans ?? {}).flatMap(([id, intent]): [string, Plan][] => {
      // A machine hacked since it settled its plan fights for the crew.
      if (id === beat.actor) return beat.side === 'party' ? [] : [[id, { intent, spoiled: null }]];
      const plan = meant.get(id);
      return plan ? [[id, { intent, spoiled: plan.spoiled ?? spoils(intent) }]] : [];
    }),
  );
}

/** A foe's role on foot: "Leader, fights as a shooter"; empty where roles don't count. */
export function roleWords(b: Battle, c: Combatant): string {
  if (!b.ground || c.side !== 'enemy' || c.kind === 'spirit' || c.kind === 'drone') return '';
  const { fights, leads } = roleOf(c);
  return leads ? `Leader, fights as a ${fights}` : fights === 'rusher' ? 'Rusher' : 'Shooter';
}
