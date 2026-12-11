import { ConfirmButton } from '../confirm.tsx';
import type { Slot } from '../storage.ts';

type StartLink = { label: string; href: string; detail?: string };

/** The same campaign and character entry points for both titles. */
export function StartActions(props: {
  resume: { label: string; detail: string; href: string } | null;
  starter: { label: string; detail: string; slot: Slot; occupied: boolean; start: () => void };
  links: readonly StartLink[];
}) {
  const { resume, starter } = props;
  return (
    <nav class="title-actions" aria-label="Start">
      {resume && (
        <button type="button" class="create" onClick={() => (location.hash = resume.href)}>
          {resume.label}
          <span class="title-sub">{resume.detail}</span>
        </button>
      )}
      <ConfirmButton
        class={resume ? undefined : 'create'}
        ask={starter.occupied}
        confirm={`Replace slot ${starter.slot}`}
        onConfirm={starter.start}
      >
        {starter.label}
        <span class="title-sub">{starter.detail}</span>
      </ConfirmButton>
      {props.links.map(({ label, href, detail }) => (
        <a key={href} class="title-link" href={href}>
          {label}
          {detail && <span class="title-sub">{detail}</span>}
        </a>
      ))}
    </nav>
  );
}
