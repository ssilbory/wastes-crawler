// What a Chrome Wastes trade post buys and sells, a row each, and what each thing does in words
// (vendor/cwn-srd/ 3.1.0, 3.3.0, 3.4.1 to 3.4.4, 3.7.0). Pure.
import { memoryStick } from '../data/memory-stick.ts';
import type { MagicItem, OperatorItem, WastesWorld } from '../data/schemas/cwn/index.ts';
import { itemOf } from '../game/cwn/wastes/links.ts';
import { itemLabel } from '../game/cwn/wastes/magic-items.ts';
import { magicStock, magicWorth } from '../game/cwn/wastes/magic-market.ts';
import { stockHere, worth } from '../game/cwn/wastes/market.ts';
import type { Payment } from '../game/cwn/wastes/money.ts';
import { onFoot, pack, present } from '../game/cwn/wastes/party.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { diceText } from './bestiary-view.ts';
import { modSuffix } from './mod-view.ts';
import { dollars } from './money-text.ts';

type Kind = OperatorItem['kind'];

const SUPPLY_LOTS = [100, 500, 2500];

/** A line of the shelf: something for a pack, magic for the rig, or a lot of cyber supplies. */
export interface ShelfRow {
  key: string;
  name: string;
  price: number;
  text: string[];
  buys: { kind: Kind; id: string } | { magic: string } | { supplies: number };
}

/** A line of what the crew could sell. */
export interface SellRow {
  key: string;
  /** Whose pack it's in; null for what the crew holds in common. */
  owner: { id: string; name: string } | null;
  name: string;
  quantity: number;
  price: number;
  text: string[];
  sells: { kind: Kind; id: string; serial: string | undefined } | { magic: string };
}

const listed = (parts: (string | false | null)[]) => parts.filter(Boolean).join(' · ');
const load = (n: number | null) => (n === null ? 'no encumbrance' : `encumbrance ${n}`);
const find = <T extends { id: string }>(list: readonly T[], id: string) =>
  list.find((x) => x.id === id);

/** An item's numbers on one line, then its description if it has one. */
export function goodsText(ctx: WastesContext, kind: Kind, id: string): string[] {
  const { weapons, armor, gear, cyberdecks } = ctx.data;
  if (kind === 'weapon') {
    const w = find(weapons, id);
    if (!w) return [];
    return [
      listed([
        w.damage && `${diceText(w.damage)} damage${w.nonLethal ? ', non-lethal' : ''}`,
        w.shock && `Shock ${w.shock.damage}/${w.shock.maxAc ?? 'any'}`,
        w.trauma && `Trauma ${diceText(w.trauma.die)} ×${w.trauma.rating}`,
        w.range && `range ${w.range.normal}/${w.range.max} m`,
        w.magazine !== null && `magazine ${w.magazine}`,
        w.burst && 'burst fire',
        w.suppress && 'can suppress',
        w.vsMachines && 'hurts machines',
        w.twoHanded && 'two hands',
        load(w.encumbrance),
      ]),
    ];
  }
  if (kind === 'armor') {
    const a = find(armor, id);
    if (!a) return [];
    const ac =
      a.kind === 'accessory'
        ? `+${a.rangedAc} ranged AC, +${a.meleeAc} melee AC`
        : `AC ${a.rangedAc} ranged, ${a.meleeAc} melee`;
    const facts = [
      ac,
      `Soak ${a.soak}`,
      a.traumaTargetModifier > 0 && `Trauma Target +${a.traumaTargetModifier}`,
      a.heavy && 'heavy',
      load(a.encumbrance),
    ];
    return a.description ? [listed(facts), a.description] : [listed(facts)];
  }
  if (kind === 'deck') {
    const d = find(cyberdecks, id);
    if (!d) return [];
    const { access, memory, cpu, shielding } = d;
    return [
      `Access ${access} · Memory ${memory} · CPU ${cpu} · Shielding ${shielding} · ${load(d.encumbrance)}`,
    ];
  }
  if (id === memoryStick.id) return [`Holds ${memoryStick.slots} programs or files off a deck.`];
  const g = find(gear, id);
  if (!g) return [];
  return g.description ? [load(g.encumbrance), g.description] : [load(g.encumbrance)];
}

const named = (ctx: WastesContext, kind: Kind): readonly { id: string; name: string }[] => {
  const { weapons, armor, gear, cyberdecks } = ctx.data;
  return { weapon: weapons, armor, gear: [...gear, memoryStick], deck: cyberdecks }[kind];
};

/** An item's name, with its mods after it. */
export function itemName(ctx: WastesContext, item: Pick<OperatorItem, 'kind' | 'id' | 'mods'>) {
  const { kind, id, mods } = item;
  const fitted = kind === 'weapon' || kind === 'armor' ? modSuffix(ctx.data, kind, mods) : '';
  return (find(named(ctx, kind), id)?.name ?? id) + fitted;
}

const WARDS = {
  physical: 'Physical saves',
  evasion: 'Evasion saves',
  mental: 'Mental saves',
  luck: 'Luck saves',
  ac: 'AC',
  soak: 'Damage Soak',
  strain: 'maximum System Strain',
} as const;

/** What an identified magic item does. */
export function magicText(ctx: WastesContext, item: MagicItem): string[] {
  if (item.kind === 'weapon')
    return [`+${item.bonus} to hit and damage`, ...goodsText(ctx, 'weapon', item.base)];
  if (item.kind === 'armor') return [`+${item.bonus} to AC`, ...goodsText(ctx, 'armor', item.base)];
  if (item.kind === 'wand') {
    const s = find(ctx.data.spells, item.spell);
    return [`Casts ${s?.name ?? item.spell} at level ${item.level}`, ...(s ? [s.text] : [])];
  }
  if (item.kind === 'elixir')
    return [
      listed([
        item.heal && `Heals ${diceText(item.heal)} hit points`,
        item.strain > 0 && `eases ${item.strain} System Strain`,
      ]),
    ];
  return [`+${item.bonus} to ${WARDS[item.ward]}`];
}

const spellName = (ctx: WastesContext, id: string) => find(ctx.data.spells, id)?.name ?? id;

export function grimoireText(ctx: WastesContext, spell: string): string[] {
  const s = find(ctx.data.spells, spell);
  return s ? [`A mage studies it to learn ${s.name}.`, s.text] : [];
}

/** Everything on the shelf here: the week's stock, the magic, and cyber supplies by the lot. */
export function shelfRows(ctx: WastesContext, w: WastesWorld): ShelfRow[] {
  return [
    ...stockHere(ctx, w).map(({ kind, id, name, price }, i) => ({
      key: `${kind}-${id}-${i}`,
      name,
      price,
      text: goodsText(ctx, kind, id),
      buys: { kind, id },
    })),
    ...magicStock(ctx, w).map(({ id, name, price }) => {
      const item = itemOf(ctx, id);
      return {
        key: `magic-${id}`,
        name,
        price,
        text: item ? magicText(ctx, item) : grimoireText(ctx, id.replace(/^grimoire:/, '')),
        buys: { magic: id },
      };
    }),
    ...SUPPLY_LOTS.map((n) => ({
      key: `supplies-${n}`,
      name: `${dollars(n)} of cyber supplies`,
      price: n,
      text: [`${dollars(pack(w).supplies)} of supplies ${onFoot(w) ? 'carried' : 'in the rig'}.`],
      buys: { supplies: n },
    })),
  ];
}

/** Everything the crew could sell here: their packs, then the magic no one is linked to. */
export function sellRows(ctx: WastesContext, w: WastesWorld): SellRow[] {
  const magic = (uid: string, name: string, text: string[]): SellRow => ({
    key: uid,
    owner: null,
    name,
    quantity: 1,
    price: magicWorth(ctx, uid, w),
    text,
    sells: { magic: uid },
  });
  const seen = new Map<string, number>();
  const packs = present(w).flatMap((o) =>
    o.inventory.map((item): SellRow => {
      const { kind, id, serial, quantity } = item;
      // Two lines of one pack can be the same thing.
      const key = [o.id, kind, id, serial ?? ''].join(':');
      const copy = seen.get(key) ?? 0;
      seen.set(key, copy + 1);
      return {
        key: `${key}#${copy}`,
        owner: { id: o.id, name: o.name },
        name: itemName(ctx, item),
        quantity,
        price: worth(ctx, kind, id),
        text: goodsText(ctx, kind, id),
        sells: { kind, id, serial },
      };
    }),
  );
  if (!w.magic) return packs;
  const goods = pack(w);
  const unlinked = goods.magic
    .filter((m) => !m.linked)
    .map((m) => {
      const item = m.identified ? itemOf(ctx, m.item) : undefined;
      return magic(m.uid, itemLabel(ctx, m), item ? magicText(ctx, item) : []);
    });
  const grimoires = goods.grimoires.map((g) =>
    magic(g.uid, `Grimoire of ${spellName(ctx, g.spell)}`, grimoireText(ctx, g.spell)),
  );
  return [...packs, ...unlinked, ...grimoires];
}

/** "Rook: Light Pistol ×2 · $100", as a row and as the filter's text. */
export const sellLine = (r: SellRow) =>
  `${r.owner ? `${r.owner.name}: ` : ''}${r.name}${r.quantity > 1 ? ` ×${r.quantity}` : ''} · ${dollars(r.price)}`;

/** What a price comes to in what it's paid in: "12 scrap", "$600 credits". */
export function payText(ctx: WastesContext, price: number, pay: Payment): string {
  if (pay === 'credits') return `${dollars(price)} credits`;
  const each = ctx.content.currency[pay === 'bullets' ? 'bullet' : 'scrap'];
  return `${Math.ceil(price / each)} ${pay}`;
}
