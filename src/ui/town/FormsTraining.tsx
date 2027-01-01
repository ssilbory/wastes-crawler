import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { artHint } from '../../render/describe-view.ts';
import type { Character, Form } from '../../data/schemas/index.ts';
import { formArts, maxForms } from '../../game/character/forms.ts';
import { setForms } from '../../game/world/practice.ts';
import type { Member, World } from '../../game/world/types.ts';
import { data } from '../builder/data.ts';
import { FormsEditor } from '../builder/FormsEditor.tsx';
import { TownPages } from './TabPanels.tsx';
import type { Act } from './TownScreen.tsx';

export const formArtOptions = (c: Character) =>
  formArts(data, c).map((id) => ({
    id,
    name: data.srd.arts.find((a) => a.id === id)?.name ?? id,
    hint: artHint(data, id),
  }));

/** A Skinshifter's forms, built and reshaped in town (1.5.15). */
export function FormsTraining(props: {
  world: World;
  member: Member;
  head: ComponentChildren;
  act: Act;
}) {
  const c = props.member.character;
  const [draft, setDraft] = useState<{ forms: Form[]; keptCount: number } | null>(null);
  const max = maxForms(data, c);
  const arts = formArtOptions(c);
  const kept = c.forms ?? [];
  // A level-up can append forms while this editor still has unsaved changes.
  const forms = draft ? [...draft.forms, ...kept.slice(draft.keptCount)] : kept;
  return (
    <TownPages
      label="Forms"
      head={props.head}
      foot={
        draft && (
          <button
            type="button"
            onClick={() => {
              let kept = false;
              props.act(() => {
                const r = setForms(props.world, data, props.member.id, forms);
                kept = r.ok;
                return r;
              });
              if (kept) setDraft(null);
            }}
          >
            Keep these forms
          </button>
        )
      }
    >
      <p class="hint">
        One form per level. A form in an empty slot is free; reshaping or dropping a kept form takes
        a day of practice, a night at the inn.
      </p>
      <FormsEditor
        forms={forms}
        arts={arts}
        max={max}
        onChange={(next) => setDraft({ forms: next, keptCount: kept.length })}
      />
    </TownPages>
  );
}
