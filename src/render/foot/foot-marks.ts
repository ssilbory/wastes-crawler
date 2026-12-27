// The team moves in force, as a fight on foot shows them (docs/rules-adaptation.md, Chrome Wastes:
// Gang up, Shield a friend, Hold a shot, Mark, and Pin): a tag over each of the crew in one,
// shielded, or pinned, and chips on the foes they are for. Pure.
import { gangOn, shieldsOf } from '../../game/cwn/combat/team.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import { PIN_HIT } from '../../rules/cwn/fire.ts';
import { capital, listed } from './odds-text.ts';

export type TeamIcon = 'pinned' | 'gang' | 'shield' | 'shielded' | 'hold' | 'marked';

export interface TeamMark {
  icon: TeamIcon;
  /** "Shielding Ives", and where there's little room "Ives" alone, beside the icon. */
  tag: string;
  brief: string;
  /** In full, for the panel and screen readers. */
  words: string;
}

const pinnedBy = (b: Battle, c: Combatant): string | null => {
  const by = c.pinned && b.combatants.find((x) => x.id === c.pinned?.by);
  return c.pinned ? `pinned down${by ? ` by ${by.name}` : ''}` : null;
};

/** A pin, one of the crew's own moves, and who shields them. `names` gives someone's plate name. */
export function crewMarks(b: Battle, c: Combatant, names: (c: Combatant) => string): TeamMark[] {
  if (c.status !== 'up') return [];
  const find = (id: string | undefined) => b.combatants.find((x) => x.id === id);
  const { gang, shield, hold } = c.team ?? {};
  const on = find(gang?.on);
  const ward = find(shield?.ward);
  const until = hold?.until === null ? null : find(hold?.until);
  const others = on ? gangOn(b, on.id).filter((x) => x !== c) : [];
  const by = shieldsOf(b, c);
  const mark = (icon: TeamIcon, doing: string, t: Combatant, more = ''): TeamMark => ({
    ...{ icon, tag: `${doing} ${names(t)}`, brief: names(t), words: `${doing} ${t.name}${more}` },
  });
  const with_ = others.length > 0 ? ` with ${listed(others.map((x) => x.name))}` : '';
  const weapon = hold && c.weapons[hold.weapon];
  const blow = weapon?.melee === true;
  const pin = pinnedBy(b, c);
  return [
    ...(pin
      ? [
          {
            ...({ icon: 'pinned', tag: 'Pinned', brief: 'Pinned' } as const),
            words: `${capital(pin)}: can’t move, ${PIN_HIT} to shoot`,
          },
        ]
      : []),
    ...(on ? [mark('gang', 'Gang on', on, with_)] : []),
    ...(ward ? [mark('shield', 'Shielding', ward)] : []),
    ...(until
      ? [
          mark(
            'hold',
            'Holding for',
            until,
            ` to ${blow ? 'act within reach' : 'act'}, with ${weapon?.name}`,
          ),
        ]
      : []),
    ...(until === null
      ? [
          {
            ...({
              icon: 'hold',
              tag: blow ? 'On guard' : 'Holding fire',
              brief: 'Anyone',
            } as const),
            words: `Holding ${weapon?.name} for any foe who comes ${blow ? 'within reach' : 'closer'}`,
          },
        ]
      : []),
    ...(by.length > 0
      ? [
          {
            icon: 'shielded',
            tag: `Shielded by ${listed(by.map(names))}`,
            brief: listed(by.map(names)),
            words: `Shielded by ${listed(by.map((s) => s.name))}`,
          } as const,
        ]
      : []),
  ];
}

export interface FoeChip {
  icon: 'pinned' | 'gang' | 'marked';
  /** How many are in the gang, or "Pinned" where there's room; empty for a mark. */
  count: string;
  words: string;
}

/** What the crew have in force on a foe: a pin, a gang and how many are in it, and a mark. */
export function foeChips(b: Battle, c: Combatant): FoeChip[] {
  if (c.status !== 'up') return [];
  const gang = gangOn(b, c.id);
  const marker = b.combatants.find((x) => x.id === c.markedBy);
  const who = listed(gang.map((x) => x.name));
  const pin = pinnedBy(b, c);
  return [
    ...(pin ? [{ icon: 'pinned', count: 'Pinned', words: pin } as const] : []),
    ...(gang.length > 0
      ? [
          {
            icon: 'gang',
            count: `${gang.length}`,
            words: `gang of ${gang.length} on it: ${who}`,
          } as const,
        ]
      : []),
    ...(marker ? [{ icon: 'marked', count: '', words: `marked by ${marker.name}` } as const] : []),
  ];
}
