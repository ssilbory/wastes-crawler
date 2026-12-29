import { useState } from 'preact/hooks';
import type { Action } from '../../game/cwn/combat/actions.ts';
import type { Command } from '../../render/cwn-commands.ts';

const options = {
  attack: 'Attack selected target',
  cover: 'Take cover',
  'total-defense': 'Total defense',
  approach: 'Drive toward target',
  retreat: 'Drive away from target',
};
type Preset = keyof typeof options;
const session = new Map<string, Preset>();
const key = (actor: string) => `wastes-crawler.chrome.default.${actor}`;

function load(actor: string): Preset {
  try {
    const saved = localStorage.getItem(key(actor));
    if (saved && Object.hasOwn(options, saved)) return saved as Preset;
  } catch {
    // The preference still works when browser storage is blocked.
  }
  return session.get(actor) ?? 'attack';
}

/** An explicit single order, chosen from the same legal commands as the combat menu. */
export function DefaultOrder(props: {
  actor: string;
  commands: readonly Command[];
  onAct: (action: Action) => void;
}) {
  const [preset, setPreset] = useState(() => load(props.actor));
  const command = props.commands.find(({ action, why }) => {
    if (why !== null) return false;
    if (preset === 'attack')
      return action.kind === 'fire-mount' || (action.kind === 'attack' && !action.burst);
    if (preset === 'approach' || preset === 'retreat') {
      const toward = preset === 'approach';
      if (action.kind === 'set-range') return action.band === (toward ? 'close' : 'extreme');
      return action.kind === 'drive' && action.toward === toward;
    }
    return (
      action.kind === (preset === 'cover' && action.kind === 'take-spot' ? 'take-spot' : preset)
    );
  });
  return (
    <div class="cmd-group default-order">
      <label class="field">
        Default order
        <select
          value={preset}
          onChange={(event) => {
            const value = event.currentTarget.value as Preset;
            setPreset(value);
            session.set(props.actor, value);
            try {
              localStorage.setItem(key(props.actor), value);
            } catch {
              // Kept for this session.
            }
          }}
        >
          {Object.entries(options).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={!command}
        title={command?.label}
        onClick={() => command && props.onAct(command.action)}
      >
        <span class="default-name">
          Use default{command ? ` · ${command.label}` : ' · unavailable'}
        </span>
      </button>
    </div>
  );
}
