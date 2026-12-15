import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { ARCANE_SKILL, artCost, artState, buyableArts } from '../../game/cwn/graced.ts';
import { darkenArts, learnArt } from '../../game/cwn/wastes/graced.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';
import { skillName } from './data.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * One Graced at the rig (CWN 6.3.1, 6.3.2; docs/rules-adaptation.md, Chrome Wastes Graced): art
 * points, new arts bought with them, and which arts go dark while cyber takes points away.
 */
export function Graced(props: { ctx: WastesContext; world: WastesWorld; o: Operator; play: Play }) {
  const { ctx, o, play } = props;
  const s = artState(ctx.data, o, ctx.rules.mods);
  const [dark, setDark] = useState<string[]>(s.dark);
  const [art, setArt] = useState('');
  const [skill, setSkill] = useState('');
  const name = (id: string) => ctx.data['graced-arts'].find((a) => a.id === id)?.name ?? id;
  const free = Math.max(0, s.points - s.spent);
  const toBuy = buyableArts(ctx.data, ctx.rules).filter((a) => !o.arts.includes(a.id));
  const toggle = (id: string) =>
    setDark(dark.includes(id) ? dark.filter((a) => a !== id) : [...dark, id]);
  return (
    <div role="group" aria-label={`${o.name}'s arts`}>
      <h3>
        {o.name}: {free} art points free ({s.earned} earned
        {s.penalty > 0 ? `, ${s.penalty} lost to cyber` : ''})
      </h3>
      {s.forced.length > 0 && (
        <p class="hint">
          Cyber leaves too few points: {s.forced.map(name).join(', ')} went dark. Pick which to let
          go.
        </p>
      )}
      {o.arts.length > 0 && (
        <fieldset class="spells">
          <legend>Dark arts (let go for cyber)</legend>
          {o.arts.map((id) => (
            <label key={id} class="check">
              <input type="checkbox" checked={dark.includes(id)} onChange={() => toggle(id)} />
              {name(id)} <span class="hint">({artCost(ctx.data, id)})</span>
            </label>
          ))}
          <div class="actions">
            <button type="button" onClick={() => play((w) => darkenArts(ctx, w, o.id, dark))}>
              Set dark arts
            </button>
          </div>
        </fieldset>
      )}
      {toBuy.length > 0 && (
        <>
          <Select
            label="New art"
            value={art}
            options={toBuy.map((a) => ({ value: a.id, label: `${a.name} (${a.cost})` }))}
            onChange={setArt}
          />
          {art === ARCANE_SKILL && (
            <Select
              label="Arcane Skill improves"
              value={skill}
              options={ctx.rules.magic.artSkills.map((x) => ({ value: x, label: skillName(x) }))}
              onChange={setSkill}
            />
          )}
          <div class="actions">
            <button
              type="button"
              disabled={art === ''}
              onClick={() => play((w) => learnArt(ctx, w, o.id, art, skill === '' ? null : skill))}
            >
              Master it
            </button>
          </div>
        </>
      )}
    </div>
  );
}
