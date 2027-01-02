import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { lineLabel, type InventoryEntry } from '../../game/character/items.ts';
import { carriers, stowWith, type Carrier } from '../../game/world/loads.ts';
import { giveItem } from '../../game/world/shop.ts';
import type { Member, World } from '../../game/world/types.ts';
import { giftChoices } from '../../render/inventory-view.ts';
import { data } from '../builder/data.ts';
import { Confirm } from '../confirm.tsx';
import type { Act } from './TownScreen.tsx';

const CARRIER: Record<Carrier['kind'], string> = {
  porter: 'porter',
  pack: 'pack beast',
  mount: 'mount',
};

/**
 * Hands one unit of a pack's line to another member or a porter, asking as the inventory does, and
 * says who has it: the pack it goes to is out of sight.
 */
export function GiveSelect(props: {
  world: World;
  from: Member;
  entry: InventoryEntry;
  index: number;
  act: Act;
}) {
  const { world: w, from, index } = props;
  const [asked, setAsked] = useState<{ id: string; question: string } | null>(null);
  const select = useRef<HTMLSelectElement>(null);
  const was = useRef(asked);
  useLayoutEffect(() => {
    if (was.current && !asked) select.current?.focus();
    was.current = asked;
  }, [asked]);
  const others = w.members.filter((m) => !m.dead && m !== from);
  const porters = carriers(w, data);
  if (others.length + porters.length === 0) return null;
  const takes = (name: string) => () => `${name} takes ${lineLabel(data, props.entry)}.`;
  const give = (to: string) =>
    props.act(
      () => giveItem(w, data, from.id, index, to),
      takes(others.find((m) => m.id === to)?.character.name ?? ''),
    );
  const pick = (to: string) => {
    const porter = porters.find((p) => p.holder.id === to)?.holder;
    if (porter) {
      props.act(() => stowWith(w, data, from.id, index, to), takes(porter.name));
      return;
    }
    const question = giftChoices(w, data, from.id, index, 1).find((g) => g.id === to)?.ask;
    if (question) setAsked({ id: to, question });
    else give(to);
  };
  if (asked)
    return (
      <Confirm
        question={asked.question}
        confirm="Give anyway"
        onConfirm={() => {
          setAsked(null);
          give(asked.id);
        }}
        onKeep={() => setAsked(null)}
      />
    );
  return (
    <select
      ref={select}
      aria-label={`Give ${props.entry.id} to`}
      value=""
      onChange={(e) => pick((e.target as HTMLSelectElement).value)}
    >
      <option value="">Give to…</option>
      {others.map((x) => (
        <option key={x.id} value={x.id}>
          {x.character.name}
        </option>
      ))}
      {porters.map((p) => (
        <option key={p.holder.id} value={p.holder.id}>
          {p.holder.name} ({CARRIER[p.kind]})
        </option>
      ))}
    </select>
  );
}
