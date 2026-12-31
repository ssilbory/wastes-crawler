// Descriptions for touch screens. On a computer, spell, art, focus, and form names show their
// description on hover (a title attribute). Phones have no hover, so beside each such name an ⓘ
// button opens the same text in a sheet at the foot of the screen. The button shows only on
// devices that can't hover (src/ui/theme/mobile.css), which also draws its ⓘ, so the glyph never
// joins the text of the page around it.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useDialog } from './dialog.ts';
import { Pages } from './Pages.tsx';

interface Shown {
  title: string;
  text: string;
}

let shown: Shown | null = null;
const listeners = new Set<() => void>();
const show = (next: Shown | null) => {
  shown = next;
  listeners.forEach((l) => l());
};

/** A held touch opens the same description as hover. Moving the finger leaves scrolling alone. */
export function usePressHint() {
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  const held = useRef(false);
  const cancel = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => cancel, []);
  return {
    onPointerDown: (e: PointerEvent) => {
      cancel();
      held.current = false;
      if (!e.isPrimary || e.pointerType === 'mouse' || !(e.target instanceof Element)) return;
      const field = e.target.closest('label');
      const option = field?.querySelector('select')?.selectedOptions[0];
      const source = option?.title ? option : e.target.closest<HTMLElement>('[title]');
      if (!source?.title) return;
      const title =
        source instanceof HTMLLabelElement
          ? source.querySelector('select')
            ? source.firstElementChild?.textContent
            : source.textContent
          : source.textContent;
      const text = source.title;
      press.current = {
        x: e.clientX,
        y: e.clientY,
        timer: window.setTimeout(() => {
          if (!source.isConnected) return;
          held.current = true;
          show({ title: title?.trim() || 'Description', text });
        }, 450),
      };
    },
    onPointerMove: (e: PointerEvent) => {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) cancel();
    },
    onTouchEnd: (e: TouchEvent) => {
      // The compatibility click would land on the newly opened backdrop.
      if (held.current && e.cancelable) e.preventDefault();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: Event) => {
      if (press.current || held.current) e.preventDefault();
    },
    onClickCapture: (e: MouseEvent) => {
      if (!held.current || e.detail === 0) return;
      held.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}

/** An ⓘ button that opens `text` under the heading `name`. */
export function HintButton(props: { name: string; text: string | undefined }) {
  if (!props.text) return null;
  const { name, text } = props;
  return (
    <button
      type="button"
      class="hint-button"
      aria-label={`About ${name}`}
      onClick={(e) => {
        // The tap opens the description and does nothing else on the screen beneath.
        e.stopPropagation();
        show({ title: name, text });
      }}
    />
  );
}

/** A name with a description: on hover with a mouse, through its ⓘ button on a touch screen. */
export function Hint(props: {
  name: string;
  text: string | undefined;
  children: ComponentChildren;
}) {
  return (
    <>
      <span class="has-hint" title={props.text}>
        {props.children}
      </span>
      <HintButton name={props.name} text={props.text} />
    </>
  );
}

/** The sheet itself, mounted once by the Shell. */
export function HintSheet() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  if (!shown) return null;
  return <HintBox title={shown.title} text={shown.text} />;
}

const hide = () => show(null);

/**
 * The open sheet, cut into pages if the text runs long: Close takes focus, Tab stays inside, and
 * Escape, Close, or a press that begins and ends on the dim around it closes it, handing focus back
 * to its ⓘ button.
 */
function HintBox(props: Shown) {
  const box = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  /** Whether the press began on the dim, so a drag out of the sheet doesn't close it. */
  const pressedOutside = useRef(false);
  useDialog({ box, focus: close, onEscape: hide, trap: true, openerInView: true });
  return (
    <div
      class="hint-sheet-backdrop"
      onMouseDown={(e) => (pressedOutside.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (pressedOutside.current && e.target === e.currentTarget) hide();
      }}
    >
      <section
        ref={box}
        class="hint-sheet panel"
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
      >
        <h3>{props.title}</h3>
        <Pages
          label="Description"
          foot={
            <button type="button" ref={close} onClick={hide}>
              Close
            </button>
          }
        >
          <p>{props.text}</p>
        </Pages>
      </section>
    </div>
  );
}
