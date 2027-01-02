import { Pages } from '../Pages.tsx';
import { Popup } from '../Popup.tsx';
import { lines } from '../ListDetail.tsx';
import './wastes-page.css';

/** Play has moved to the rig, after the party on foot was lost or beaten. */
export function HandoverPopup(props: {
  view: { title: string; lines: readonly string[] };
  onRead: () => void;
}) {
  const { view, onRead } = props;
  return (
    <Popup
      size="screen"
      class="wastes-popup"
      label={view.title}
      title={view.title}
      onClose={onRead}
      footer={
        <button type="button" class="create" onClick={onRead}>
          Play on from the rig
        </button>
      }
    >
      <Pages label="What happened">{lines(view.lines)}</Pages>
    </Popup>
  );
}
