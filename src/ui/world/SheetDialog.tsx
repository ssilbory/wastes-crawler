import type { ComponentChildren } from 'preact';
import { Popup } from '../Popup.tsx';

/** A titled sheet over the whole screen that scrolls, for content not yet cut into pages. */
export function SheetDialog(props: {
  title: string;
  onClose: () => void;
  children: ComponentChildren;
}) {
  return (
    <Popup size="screen" scrolls label={props.title} title={props.title} onClose={props.onClose}>
      {props.children}
    </Popup>
  );
}
