import type { ComponentProps } from 'preact';
import { createPortal } from 'preact/compat';
import { useRef, useState } from 'preact/hooks';
import { ConfirmButton } from './confirm.tsx';
import { Pages } from './Pages.tsx';
import { Popup } from './Popup.tsx';

/**
 * A button for something with a loss to spell out: the first press opens a popup that says what,
 * and the button in it does it. With no warning it's a ConfirmButton.
 */
export function WarnButton(
  props: ComponentProps<typeof ConfirmButton> & {
    warning: string | null;
    /** The popup's heading. */
    heading: string;
    /** The popup's button that does nothing. */
    keep?: string;
  },
) {
  const { warning, heading, keep = 'Keep', ...rest } = props;
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  if (warning === null) return <ConfirmButton {...rest} />;
  return (
    <>
      <button
        ref={button}
        type="button"
        class={rest.class}
        disabled={rest.disabled}
        title={rest.title}
        aria-label={rest.label}
        onClick={() => setAsking(true)}
      >
        {rest.children}
      </button>
      {/* Outside the panel: a container query's box would hold a fixed popup to its own size. */}
      {asking &&
        createPortal(
          <Popup
            size="screen"
            class="warn-popup"
            label={heading}
            title={heading}
            onClose={() => setAsking(false)}
            returnTo={button.current}
            footer={
              <div class="actions">
                <button
                  type="button"
                  class="danger"
                  onClick={() => {
                    setAsking(false);
                    rest.onConfirm();
                  }}
                >
                  {rest.confirm}
                </button>
                <button type="button" onClick={() => setAsking(false)}>
                  {keep}
                </button>
              </div>
            }
          >
            <Pages label={heading}>
              <p>{warning}</p>
            </Pages>
          </Popup>,
          document.body,
        )}
    </>
  );
}
