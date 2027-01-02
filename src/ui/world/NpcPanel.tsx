import { useState } from 'preact/hooks';
import { firstAid, healers } from '../../game/world/first-aid.ts';
import { parseInstitutionId } from '../../game/world/institution-projects.ts';
import { dismiss } from '../../game/world/hire.ts';
import { captiveOf, MAX_NPCS, typeOf } from '../../game/world/npcs.ts';
import type { TownResult } from '../../game/world/services.ts';
import type { Npc, World } from '../../game/world/types.ts';
import { shareText } from '../../game/world/wording.ts';
import { townName } from '../../render/quest-view.ts';
import { data } from '../builder/data.ts';
import { ConfirmButton } from '../confirm.tsx';
import { PanelPages } from './PanelPages.tsx';

function escortTo(questId: string): string {
  const step = data.content.quests.find((q) => q.id === questId)?.objectives[0];
  return step?.kind === 'escort' ? step.to : questId;
}

/** What an NPC is to the party, in a few words. */
export function role(w: World, n: Npc): string {
  const t = typeOf(data, n);
  if (
    n.kind === 'undead' ||
    n.kind === 'beast' ||
    n.kind === 'summon' ||
    n.kind === 'tree' ||
    n.kind === 'companion' ||
    n.kind === 'thrall'
  ) {
    const master = w.members.find((m) => m.id === n.master)?.character.name;
    const kind = {
      undead: 'undead, serving',
      beast: 'beast, following',
      summon: 'summoned until dawn, serving',
      tree: 'woken tree, serving',
      thrall: 'enthralled, serving',
      companion: n.chosen ? 'chosen friend of' : 'companion of',
    }[n.kind];
    return master ? `${kind} ${master}` : n.kind;
  }
  if (n.kind === 'pack') return 'pack beast';
  if (n.kind === 'recruit') {
    const found = parseInstitutionId(data, n.type);
    return `journeyman, bound for ${found?.site.name} to run ${found?.institution.name}`;
  }
  if (t) return `${t.name}, ${shareText(t.share)}${n.owed > 0 ? `, owed ${n.owed} crowns` : ''}`;
  const to = n.kind === 'captive' ? captiveOf(data, n.type).destination : escortTo(n.type);
  const town = townName(data, to);
  return `${n.kind === 'captive' ? 'rescued' : 'escorted'}, bound for ${town}`;
}

/** The NPC slots, and first aid for anyone hurt. */
export function NpcPanel(props: { world: World; onChange: () => void }) {
  const w = props.world;
  const medics = healers(w, data);
  const hurt = [
    ...w.members
      .filter((m) => !m.dead && m.character.hp.current < m.character.hp.max)
      .map((m) => ({ id: m.id, name: m.character.name })),
    ...w.npcs
      // Bandages do nothing for the undead, summoned servants, or trees.
      .filter((n) => !['undead', 'summon', 'tree'].includes(n.kind) && n.hp < n.maxHp)
      .map((n) => ({ id: n.id, name: n.name })),
  ];
  const [healer, setHealer] = useState('');
  const [patient, setPatient] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const run = (action: () => TownResult) => {
    const r = action();
    setMessage(r.ok ? null : r.reason);
    props.onChange();
  };
  const by = medics.find((h) => h.id === healer) ?? medics[0];
  const to = hurt.find((p) => p.id === patient) ?? hurt[0];
  return (
    <PanelPages
      label="NPCs"
      heading={
        <>
          NPCs ({w.npcs.length}/{MAX_NPCS})
        </>
      }
      message={message}
    >
      {w.npcs.length === 0 && <p class="hint">Hire help at a tavern, or rescue captives.</p>}
      <ul class="tavern-list">
        {w.npcs.map((n) => (
          <li key={n.id}>
            <span>
              <strong>{n.name}</strong> {role(w, n)} · HP {n.hp}/{n.maxHp}
              {n.quitting && ' · leaving at the next town'}
              {n.inventory.length > 0 && ` · carrying ${n.inventory.length} items`}
            </span>
            <ConfirmButton
              label={`${parting(n)} ${n.name}`}
              confirm={`${parting(n)} for good`}
              onConfirm={() => run(() => dismiss(w, data, n.id))}
            >
              {parting(n)}
            </ConfirmButton>
          </li>
        ))}
      </ul>
      {by && to && !w.encounter && (
        <div class="button-lines" role="group" aria-label="First aid">
          <label>
            Healer{' '}
            <select
              value={by.id}
              onChange={(e) => setHealer((e.target as HTMLSelectElement).value)}
            >
              {medics.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>{' '}
          <label>
            Patient{' '}
            <select
              value={to.id}
              onChange={(e) => setPatient((e.target as HTMLSelectElement).value)}
            >
              {hurt.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>{' '}
          <button type="button" onClick={() => run(() => firstAid(w, data, by.id, to.id))}>
            First aid
          </button>
        </div>
      )}
    </PanelPages>
  );
}

/** What parting with a follower is called, by what kind of follower they are. */
export function parting(n: Npc): string {
  if (n.kind === 'undead' || n.kind === 'summon' || n.kind === 'thrall') return 'Release';
  if (n.kind === 'companion') return 'Send away';
  if (n.kind === 'beast' || n.kind === 'pack') return 'Set loose';
  if (n.kind === 'tree') return 'Let it root';
  return 'Dismiss';
}
