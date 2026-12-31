import type { Member } from '../../game/world/types.ts';
import { characterSheet } from '../../game/character/derived.ts';
import { levelLine } from '../../render/town-view.ts';
import { data } from '../builder/data.ts';
import { findDisease } from '../../game/world/ailing.ts';
import { hpLevel } from '../../render/hp-level.ts';
import type { Character } from '../../data/schemas/index.ts';
import { Pages } from '../Pages.tsx';
import { CharacterPortrait, conditionOf } from './CharacterPortrait.tsx';

/** The longest card's numbers in characters, which set how many cards share a row on a phone. */
const longestNumbers = (members: Member[]) =>
  Math.max(
    ...members.map(({ character: c }) => {
      const strain = `${c.strain.value}/${characterSheet(c, data).strainMax}`;
      const text = `HP ${c.hp.current}/${c.hp.max} · Str ${strain}`;
      // Digits are wide: past six, each counts for two.
      return text.length + Math.max(0, text.replace(/\D/g, '').length - 6);
    }),
  );

const percent = (c: Character) => Math.round((Math.max(0, c.hp.current) / c.hp.max) * 100);

/** Its conditions but for Dead and Frail, which are in the card's first line. */
export function tags(m: Member): string[] {
  if (m.dead) return [];
  return [
    m.reviving && 'unconscious',
    m.hungry && 'Hungry',
    m.sleepless && 'Sleepless',
    m.cold && 'Cold',
    m.poisoned && 'Poisoned',
    m.disease && findDisease(data, m.disease.id).name,
    m.character.strain.broken && 'Broken',
    m.slept && 'slept today',
  ].filter((t): t is string => typeof t === 'string');
}

/**
 * Each member's health, strain, and conditions, kept to one line where it can be (Sam's call):
 * strain reads Str, Frail is a big F beside it, and Dead stands in for the numbers. As a `strip` it runs across the status bar, one
 * small card a member, so it stays on screen while the rest scrolls (party-strip.css); the level
 * line moves into each card's hover text there. In full it is cut into pages.
 */
export function PartyPanel(props: {
  members: Member[];
  strip?: boolean;
  onMember?: (id: string) => void;
}) {
  const strip = props.strip === true;
  const party = (
    <>
      <h2 class={strip ? 'sr-only' : undefined}>Party</h2>
      <ul style={strip ? { '--numbers': longestNumbers(props.members) } : undefined}>
        {props.members.map((m) => {
          const c = m.character;
          const conditions = tags(m);
          const max = characterSheet(c, data).strainMax;
          const details = strip ? [levelLine(data, c), ...conditions] : [];
          if (strip && props.onMember && !m.dead) {
            details.push('Str: System Strain');
            if (m.frail) details.push('F: Frail');
          }
          return (
            <li
              key={m.id}
              class={m.dead ? 'gone' : undefined}
              title={strip ? details.join(' · ') : undefined}
            >
              <CharacterPortrait character={c} now={conditionOf(m)} />
              <span class="member-head">
                <strong>{c.name}</strong>
                <span class="slot-stats">
                  {m.dead ? (
                    'Dead'
                  ) : (
                    <>
                      HP {c.hp.current}/{c.hp.max} · <abbr title="System Strain">Str</abbr>{' '}
                      {c.strain.value}/{max}
                      {m.frail && (
                        <b class="frail-mark" title="Frail">
                          <span aria-hidden="true">F</span>
                          <span class="sr-only">Frail</span>
                        </b>
                      )}
                    </>
                  )}
                </span>
              </span>
              <span class={`hp-bar ${hpLevel(percent(c))}`} aria-hidden="true">
                <span style={{ width: `${percent(c)}%` }} />
              </span>
              {!strip && <span class="slot-stats">{levelLine(data, c)}</span>}
              {conditions.length > 0 && (
                <span class="conditions">
                  {conditions.map((t) => (
                    <span key={t} class="chip">
                      {t}
                    </span>
                  ))}
                </span>
              )}
              {strip && !m.dead && (m.frail || conditions.length > 0) && (
                <span class="face-mark" aria-hidden="true">
                  !
                </span>
              )}
              {props.onMember && (
                <button
                  type="button"
                  class="party-member-open"
                  aria-label={`Open ${c.name}'s character sheet`}
                  onClick={() => props.onMember?.(m.id)}
                />
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
  return (
    <section class={strip ? 'party-panel party-strip' : 'panel party-panel'} aria-label="Party">
      {strip ? party : <Pages label="The party">{party}</Pages>}
    </section>
  );
}
