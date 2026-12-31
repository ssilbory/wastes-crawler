import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { World } from '../../game/world/types.ts';
import {
  addAlerts,
  alertSnapshot,
  alertsSince,
  shortLine,
  spoken,
  type Alert,
  type AlertSnapshot,
  type Shown,
} from '../../render/alert-view.ts';
import { data } from '../builder/data.ts';
import { useMedia } from '../media.ts';
import { useSettings } from '../settings-store.ts';

/** How long a notice stays up, and how many stack at once (the oldest gives way). */
const LIFE_MS = 10_000;
const MOST = 5;
const ICONS: Record<Alert['kind'], string> = {
  strain: '⚠',
  quest: '✦',
  inn: '♪',
  siege: '⚔',
  craft: '⚠',
};

/**
 * The notices beside the screen. `track` runs after every change to the world and raises a notice
 * for each thing that changed (alert-view.ts); `fresh` marks a world just opened, which raises none.
 */
export function useAlerts() {
  const last = useRef<AlertSnapshot | null>(null);
  const ids = useRef(0);
  const [now, setNow] = useState<{ shown: Shown[]; newest: number }>({ shown: [], newest: -1 });
  const [news, setNews] = useState({ id: 0, text: '' });
  const track = (w: World, fresh = false) => {
    const before = last.current;
    last.current = alertSnapshot(w, data);
    if (fresh || !before) return;
    const found = alertsSince(before, w, data);
    if (found.length === 0) return;
    setNews(({ id }) => ({ id: id + 1, text: spoken(found) }));
    setNow((s) => {
      const next = addAlerts(s.shown, found, ids.current, MOST);
      ids.current = next.nextId;
      return next;
    });
  };
  const dismiss = (id: number) =>
    setNow((s) => ({ ...s, shown: s.shown.filter((a) => a.id !== id) }));
  return { ...now, news, track, dismiss };
}
export type Alerts = ReturnType<typeof useAlerts>;

/**
 * Where a full notice would cover a button: a phone, or a window whose bar runs under its corner.
 * One line stands for them all there (notices.css).
 */
export function useOneLine(): boolean {
  const large = useSettings().textSize === 'large';
  return useMedia(`(max-width: ${large ? 1560 : 1340}px), (max-height: 600px)`);
}

/** What takes the focus when nothing it had before is left: a dialog that is open, or the ☰ menu. */
const SPARE = ['.pop-out > .pop-out-card, .sheet-dialog button', '.app-menu-button'];

/**
 * Keeps the keyboard's place as notices go, closed or run out: focus lost with one moves to the
 * notices left, and from the last back to what had it before. Focus outside them never moves.
 */
function useNoticeFocus() {
  const box = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement | null>(null);
  // Read before this render takes the focused notice away.
  const held = !!box.current?.contains(document.activeElement);
  useLayoutEffect(() => {
    if (!held || box.current?.contains(document.activeElement)) return;
    const next = [
      box.current?.querySelector<HTMLElement>('.toast-open, .toast-close'),
      before.current,
      ...SPARE.map((what) => document.querySelector<HTMLElement>(what)),
    ];
    for (const el of next) {
      el?.focus();
      if (el && document.activeElement === el) return;
    }
  });
  const onFocusIn = (e: FocusEvent) => {
    const from = e.relatedTarget as HTMLElement | null;
    if (from && !box.current?.contains(from)) before.current = from;
  };
  return { ref: box, onFocusIn };
}

export function Toasts(props: { alerts: Alerts; oneLine: boolean }) {
  const { shown, news, dismiss } = props.alerts;
  const focus = useNoticeFocus();
  const all = shown.map((a) => (
    <Toast key={a.id} alert={a} own={!props.oneLine} onDismiss={() => dismiss(a.id)} />
  ));
  return (
    <>
      {/* Read out here alone, so closing or opening a notice doesn't read it again. */}
      <p class="sr-only toast-spoken" aria-live="polite">
        <span key={news.id}>{news.text}</span>
      </p>
      {props.oneLine ? (
        <ToastLine {...props.alerts} focus={focus}>
          {all}
        </ToastLine>
      ) : (
        <div class="toasts" {...focus}>
          <Expiry shown={shown} onEnd={dismiss} />
          {all}
        </div>
      )}
    </>
  );
}

/** The newest notice in a line, and how many more there are; pressed, it opens them all, as a log. */
function ToastLine(
  props: Alerts & { focus: ReturnType<typeof useNoticeFocus>; children: ComponentChildren },
) {
  const { shown, dismiss, focus } = props;
  const box = focus.ref;
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const newest = shown.find((a) => a.id === props.newest) ?? shown.at(-1);
  const some = newest !== undefined;
  useEffect(() => {
    if (!some) setOpen(false);
  }, [some]);
  // Before paint, so Escape works the moment the list shows.
  useLayoutEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const at = document.activeElement;
      if (e.key !== 'Escape' || !(at === document.body || box.current?.contains(at))) return;
      e.stopPropagation();
      setOpen(false);
      opener.current?.focus();
    };
    // On the way down, ahead of the screen's, the menu's and a dialog's own Escape.
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [open, box]);
  if (!newest) return null;
  const short = shortLine(newest);
  const more = shown.length > 1 ? `, and ${shown.length - 1} more` : '';
  return (
    <div class="toasts one-line" {...focus}>
      {/* None goes by itself while they are being read. */}
      {!open && <Expiry shown={shown} onEnd={dismiss} />}
      <div class={`toast-line toast-${newest.kind}`}>
        <button
          ref={opener}
          type="button"
          class="toast-open"
          aria-label={`${short}${more}`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span class="toast-short">{short}</span>
          {more && <span class="toast-more">{more}</span>}
          <span class="toast-turn" aria-hidden="true">
            {open ? '▴' : '▾'}
          </span>
        </button>
        {!open && (
          <button
            type="button"
            class="toast-close"
            aria-label="Dismiss"
            onClick={() => {
              dismiss(newest.id);
              opener.current?.focus();
            }}
          >
            ✕
          </button>
        )}
      </div>
      {open && (
        <div class="toast-all" role="group" aria-label="Notices" data-scrolls="log" tabIndex={0}>
          {props.children}
        </div>
      )}
    </div>
  );
}

/** Takes each notice away in its time, but for strain and spoilt work, which wait to be closed. */
function Expiry(props: { shown: Shown[]; onEnd: (id: number) => void }) {
  return (
    <>
      {props.shown
        .filter((a) => !a.entries && a.kind !== 'craft')
        .map((a) => (
          <Timer key={a.id} onEnd={() => props.onEnd(a.id)} />
        ))}
    </>
  );
}

function Timer(props: { onEnd: () => void }) {
  useEffect(() => {
    const timer = setTimeout(props.onEnd, LIFE_MS);
    return () => clearTimeout(timer);
  }, []);
  return null;
}

/** A notice in full. The strain ones scroll in a window of their own, if it stands by itself. */
function Toast(props: { alert: Shown; own: boolean; onDismiss: () => void }) {
  const { alert } = props;
  const entries = alert.entries;
  return (
    <div class={`toast toast-${alert.kind}`} role="group" aria-label={alert.title}>
      <span class="toast-icon" aria-hidden="true">
        {ICONS[alert.kind]}
      </span>
      <div>
        <h3>{alert.title}</h3>
        {alert.text && <p>{alert.text}</p>}
        {entries && (
          <ul
            class="toast-entries"
            {...(props.own && {
              'aria-label': `${alert.title} notices`,
              'data-scrolls': 'log',
              tabIndex: 0,
            })}
          >
            {entries.map((e, i) => (
              <li key={entries.length - i}>
                <strong>{e.title}</strong> {e.text}
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" class="toast-close" aria-label="Dismiss" onClick={props.onDismiss}>
        ✕
      </button>
    </div>
  );
}
