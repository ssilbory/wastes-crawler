import { useEffect, useRef, useState } from 'preact/hooks';
import type { KeyRow } from '../../render/key-help.ts';
import { useKeys } from '../keys.ts';
import { Pages } from '../Pages.tsx';
import { Popup } from '../Popup.tsx';

/** A Keys button, and `?` (again to close), for the list of keys this screen answers to (render/key-help.ts). */
export function KeyHelp(props: { rows: readonly KeyRow[] }) {
  const [open, setOpen] = useState(false);
  const shown = useRef(open);
  shown.current = open;
  const toggle = useRef<HTMLButtonElement>(null);
  // A screen kept mounted under a hidden wrapper doesn't answer `?`.
  useKeys({ '?': () => setOpen(true) }, () => !toggle.current?.closest('[hidden]'));
  // The open sheet owns the keyboard, so `?` closing it is heard here; the press that opened it is already handled.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.repeat || e.defaultPrevented || !shown.current) return;
      e.preventDefault();
      setOpen(false);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button
        type="button"
        ref={toggle}
        class="secondary key-help-toggle"
        aria-keyshortcuts="Shift+?"
        onClick={() => setOpen(true)}
      >
        Keys
      </button>
      {open && (
        <Popup
          size="screen"
          class="keys-sheet"
          label="Keys"
          title="Keys"
          onClose={() => setOpen(false)}
        >
          <Pages label="The keys">
            <table class="key-help">
              <thead>
                <tr>
                  <th scope="col">Key</th>
                  <th scope="col">Does</th>
                </tr>
              </thead>
              <tbody>
                {props.rows.map((r) => (
                  <tr key={r.keys + r.does}>
                    <td>
                      <kbd>{r.keys}</kbd>
                    </td>
                    <td>{r.does}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Pages>
        </Popup>
      )}
    </>
  );
}
