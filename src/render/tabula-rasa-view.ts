// The tabs of the Tabula Rasa popup (src/ui/world/TabulaRasaDialog.tsx) and what its footer says is
// left to pick (docs/rules-adaptation.md, Potions: Tabula Rasa). Pure.
import type { Step, StepStatus } from '../game/character/creation.ts';

export type SlateTab = 'background' | 'foci' | 'magic' | 'free-skill' | 'preview';

/** Each tab with the creation steps made on it. */
const TABS: readonly { key: SlateTab; label: string; steps: readonly Step[] }[] = [
  { key: 'background', label: 'Background', steps: ['background', 'class'] },
  { key: 'foci', label: 'Foci', steps: ['foci'] },
  { key: 'magic', label: 'Magic', steps: ['magic'] },
  { key: 'free-skill', label: 'Free skill', steps: ['free-skill'] },
  { key: 'preview', label: 'Preview', steps: [] },
];

/** The tabs for a class: one that casts nothing has no Magic. */
export const slateTabs = (casts: boolean) => TABS.filter((t) => casts || t.key !== 'magic');

/** The tabs with a pick missing or wrong, or null once every pick is made. */
export function slateMissing(steps: Record<Step, StepStatus>, casts: boolean): string | null {
  const left = slateTabs(casts).filter((t) => t.steps.some((s) => steps[s].state !== 'ok'));
  return left.length > 0 ? `Still needed: ${left.map((t) => t.label).join(', ')}.` : null;
}
