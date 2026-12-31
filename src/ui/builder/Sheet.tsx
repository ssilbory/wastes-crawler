import type { Character } from '../../data/schemas/index.ts';
import { characterSheet, type Preview } from '../../game/character/derived.ts';
import type { EquipmentSummary } from '../../game/character/equipment.ts';
import type { Skills } from '../../game/character/skills.ts';
import { data, signed } from './data.ts';
import {
  Attributes,
  Casting,
  Equipment,
  Foci,
  Forms,
  Numbers,
  Pack,
  Saves,
  SkillList,
  Spells,
  WhoLine,
} from './sheet-parts.tsx';

/** Derived stats for the character in progress, before HP is rolled. */
export function PreviewSheet(props: {
  preview: Preview;
  skills: Skills;
  equipment: EquipmentSummary | null;
  effort: number | null;
}) {
  const { preview } = props;
  return (
    <aside class="sheet" aria-label="Character preview">
      <h2>Preview</h2>
      <Attributes scores={preview.scores} modifiers={preview.modifiers} />
      <p>Attack bonus: {preview.attackBonus === null ? '–' : signed(preview.attackBonus)}</p>
      <h3>Saves</h3>
      <Saves saves={preview.saves} />
      {props.effort !== null && <p>Effort: {props.effort}</p>}
      {props.equipment && <Equipment equipment={props.equipment} />}
      <h3>Skills</h3>
      <SkillList skills={props.skills} />
    </aside>
  );
}

/** The finished character as the builder shows it, whole; elsewhere it is in tabs (SheetTabs.tsx). */
export function CharacterSheet(props: { character: Character }) {
  const c = props.character;
  const sheet = characterSheet(c, data);
  return (
    <section class="sheet final" data-testid="character-sheet" aria-label="Character sheet">
      <h2>{c.name}</h2>
      <WhoLine character={c} sheet={sheet} />
      <Numbers character={c} sheet={sheet} />
      <h3>Skills</h3>
      <SkillList skills={c.skills} />
      <Equipment equipment={sheet.equipment} />
      <Pack character={c} />
      {sheet.magic && (
        <>
          <Casting character={c} magic={sheet.magic} />
          {(c.forms ?? []).length > 0 && (
            <>
              <h4>Forms</h4>
              <Forms character={c} />
            </>
          )}
          <Spells character={c} />
        </>
      )}
      <Foci character={c} />
    </section>
  );
}
