import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Member, World } from '../../game/world/types.ts';
import type { OrderRow } from '../../render/keeper-rows.ts';
import { ListDetail } from '../ListDetail.tsx';
import { TownPages, TownPanel } from './TabPanels.tsx';

// What the shop, the craftsman, the alchemist and the wizard share.

/** The member dealt for, one of the living, and a select to change them. */
export function useBuyer(w: World): {
  buyer: Member | undefined;
  pick: (label: string) => ComponentChildren;
} {
  const living = w.members.filter((m) => !m.dead);
  const [who, setWho] = useState('');
  const buyer = living.find((m) => m.id === who) ?? living[0];
  return {
    buyer,
    pick: (label) => (
      <label>
        <span>{label}</span>
        <select value={buyer?.id} onChange={(e) => setWho(e.currentTarget.value)}>
          {living.map((m) => (
            <option key={m.id} value={m.id}>
              {m.character.name}
            </option>
          ))}
        </select>
      </label>
    ),
  };
}

/** A tab with no one to deal with, or no one to deal for. */
export function NoOne(props: { label: string; children: ComponentChildren }) {
  return (
    <TownPages label={props.label}>
      <p>{props.children}</p>
    </TownPages>
  );
}

/** A craftsman, alchemist or wizard the party hasn't called on this month. */
export function CallOn(props: { keeper: { name: string; text: string }; onCall: () => void }) {
  const { name, text } = props.keeper;
  return (
    <TownPages
      label={name}
      foot={
        <button type="button" class="create" onClick={props.onCall}>
          Call on {name}
        </button>
      }
    >
      <p>{text}</p>
    </TownPages>
  );
}

/** What the party ordered here, and what of it is ready. */
export function Ordered<T>(props: {
  orders: OrderRow<T>[];
  buyer: Member;
  head: ComponentChildren;
  icon?: (order: T) => ComponentChildren;
  onCollect: (index: number) => void;
}) {
  return (
    <TownPanel label="Ordered" head={props.head}>
      <ListDetail
        label="Ordered"
        items={props.orders}
        row={(o) => (
          <>
            {props.icon?.(o.order)} {o.line}
          </>
        )}
        text={(o) => <p>{o.ready ? 'Ready to collect.' : `Not done yet: ${o.line}.`}</p>}
        actions={(o) =>
          o.ready && (
            <button type="button" onClick={() => props.onCollect(o.index)}>
              Collect for {props.buyer.character.name}
            </button>
          )
        }
      />
    </TownPanel>
  );
}
