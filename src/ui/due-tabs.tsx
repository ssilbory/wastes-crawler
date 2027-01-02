import type { PageTab } from '../render/campaign-view.ts';
import './due-tabs.css';

/** Tabs for `Tabs`, with a dot, and its words for a screen reader, on each with something due. */
export const dueTabs = <K extends string>(tabs: readonly PageTab<K>[]) =>
  tabs.map(({ key, label, due }) => ({
    key,
    text: due ? `${label}: ${due}` : label,
    label: (
      <>
        {label}
        {due && (
          <>
            <span class="due-dot" aria-hidden="true" />
            <span class="sr-only">: {due}</span>
          </>
        )}
      </>
    ),
  }));
