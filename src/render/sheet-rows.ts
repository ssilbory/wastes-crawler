// The tabs of a Chrome operator's sheet, and the rows of its Gear, Cyber, and Magic tabs
// (vendor/cwn-srd/ 2.5.2, 3.3.1, 3.3.2, 3.6.1, 6.1.3, 6.2, 6.3.1). Pure.
import type { Operator, OperatorItem, WastesWorld } from '../data/schemas/cwn/index.ts';
import { deckOf, fileSlots } from '../game/cwn/hacking.ts';
import { operatorSheet } from '../game/cwn/sheet.ts';
import { elsewhere, present } from '../game/cwn/wastes/party.ts';
import { busy } from '../game/cwn/wastes/sites.ts';
import { stickSlots, transferBlock } from '../game/cwn/wastes/storage.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { goodsText, itemName } from './goods-view.ts';
import { modSuffix } from './mod-view.ts';
import { cyberText } from './service-rows.ts';

export type SheetTab = 'sheet' | 'gear' | 'cyber' | 'deck' | 'magic' | 'give';

const TABS: readonly { key: SheetTab; label: string }[] = [
  { key: 'sheet', label: 'Sheet' },
  { key: 'gear', label: 'Gear' },
  { key: 'cyber', label: 'Cyber' },
  { key: 'deck', label: 'Deck' },
  { key: 'magic', label: 'Magic' },
  { key: 'give', label: 'Give' },
];

const casts = (o: Operator) => o.spells.length + o.arts.length + o.designs.length > 0;

/** The tabs with something in them: the sheet and the gear always. */
export function sheetTabs(ctx: WastesContext, w: WastesWorld, o: Operator) {
  const coded =
    deckOf(ctx.data, o) !== null || o.programs.length + stickSlots(o) + fileSlots(w, o) > 0;
  const has: Record<SheetTab, boolean> = {
    sheet: true,
    gear: true,
    cyber: o.cyber.length + o.syndromes.length > 0,
    deck: coded,
    magic: casts(o),
    give: present(w).length > 1 && transferBlock(w, o.id) === null,
  };
  return TABS.filter((t) => has[t.key]);
}

export interface SheetRow {
  key: string;
  name: string;
  line: string;
  text: string[];
}

/** Something to put on, take off, or plug in. */
export interface Equip {
  label: 'Wear' | 'Take off' | 'Use deck' | 'Put away';
  kind: 'armor' | 'deck';
  id: string | null;
  serial: string | undefined;
}

export interface GearRow extends SheetRow {
  item: OperatorItem;
  active: boolean;
  equip: Equip | null;
}

/** What the operator wears and the deck in use, then the rest of the pack. */
export function gearRows(ctx: WastesContext, w: WastesWorld, o: Operator): GearRow[] {
  const locked = (busy(w) ?? elsewhere(w, o.id)) !== null;
  const worn = o.inventory.find(
    (i) => i.kind === 'armor' && i.id === o.worn && i.serial === o.wornSerial,
  );
  const deck = o.inventory.find((i) => i.kind === 'deck' && i.id === o.deck);
  const seen = new Map<string, number>();
  const row = (item: OperatorItem, active: boolean): GearRow => {
    const { kind, id, serial } = item;
    // Two lines of one pack can be the same thing, and so can what's worn and its spare.
    const base = [kind, id, serial].filter(Boolean).join(':');
    const copy = seen.get(base) ?? 0;
    seen.set(base, copy + 1);
    const name = itemName(ctx, item);
    const suit =
      kind === 'armor' && ctx.data.armor.some((a) => a.id === id && a.kind !== 'accessory');
    const usable = !locked && (active || (item !== worn && item !== deck));
    const equip = (label: Equip['label'], as: Equip['kind']): Equip => ({
      label,
      kind: as,
      id: active ? null : id,
      serial,
    });
    const state = active ? (kind === 'armor' ? ' · Worn' : ' · In use') : '';
    return {
      key: copy > 0 ? `${base}#${copy}` : base,
      name,
      line: `${item.quantity > 1 ? `${item.quantity}× ` : ''}${name}${state}`,
      text: goodsText(ctx, kind, id),
      item,
      active,
      equip: !usable
        ? null
        : suit
          ? equip(active ? 'Take off' : 'Wear', 'armor')
          : kind === 'deck'
            ? equip(active ? 'Put away' : 'Use deck', 'deck')
            : null,
    };
  };
  const on = [worn, deck].flatMap((i) => (i ? [row({ ...i, quantity: 1 }, true)] : []));
  const pack = o.inventory.flatMap((item) => {
    if (item !== worn && item !== deck) return [row(item, false)];
    if (item.quantity === 1) return [];
    const spare = row({ ...item, quantity: item.quantity - 1 }, false);
    return [{ ...spare, equip: null }];
  });
  return [...on, ...pack];
}

/** Each system installed, with its mods and what's wrong with it, then any chrome syndromes. */
export function cyberRows(ctx: WastesContext, w: WastesWorld, o: Operator): SheetRow[] {
  const systems = o.cyber.map((c, i): SheetRow => {
    const care = w.cyberCare[`${o.id}:${c.id}`];
    const name =
      (ctx.data.cyberware.find((s) => s.id === c.id)?.name ?? c.id) +
      modSuffix(ctx.data, 'cyber', c.mods);
    return {
      key: `${c.id}#${i}`,
      name,
      line: name + (care?.malfunction ? ' · malfunctioning' : ''),
      text: [
        ...(care?.malfunction ? [`Malfunctioning: ${care.malfunction}.`] : []),
        ...(c.complication ? [`Complication: ${c.complication}.`] : []),
        ...cyberText(ctx, c.id),
        ...(care ? [`Upkeep is due on day ${care.due}.`] : []),
      ],
    };
  });
  const syndromes = o.syndromes.map((id): SheetRow => {
    const s = ctx.data['chrome-syndromes'].find((x) => x.id === id);
    return {
      key: `syndrome-${id}`,
      name: s?.name ?? id,
      line: `Chrome syndrome: ${s?.name ?? id}`,
      text: s ? [s.text] : [],
    };
  });
  return [...systems, ...syndromes];
}

/** System Strain and Alienation, on one line. */
export function strainText(ctx: WastesContext, o: Operator): string {
  const { cyber } = operatorSheet(ctx.data, ctx.rules, o);
  return [
    `System Strain ${cyber.strain} of ${cyber.strainMax} permanent`,
    `Alienation ${o.alienation} of ${cyber.alienationMax}`,
  ].join(' · ');
}

/** The spells, arts, and spirit designs an operator knows. */
export function knownMagic(ctx: WastesContext, o: Operator): SheetRow[] {
  const dark = operatorSheet(ctx.data, ctx.rules, o).arts?.dark ?? [];
  const known = (
    kind: string,
    list: readonly { id: string; name: string; text: string }[],
    ids: readonly string[],
    state: (id: string) => string,
  ) =>
    ids.map((id): SheetRow => {
      const x = list.find((e) => e.id === id);
      const name = x?.name ?? id;
      return {
        key: `${kind}-${id}`,
        name,
        line: `${kind}: ${name}${state(id)}`,
        text: x ? [x.text] : [],
      };
    });
  const powers = ctx.data['spirit-powers'];
  return [
    ...known('Spell', ctx.data.spells, o.spells, (id) =>
      o.prepared.includes(id) ? ' · prepared' : '',
    ),
    ...known('Art', ctx.data['graced-arts'], o.arts, (id) => (dark.includes(id) ? ' · dark' : '')),
    ...o.designs.map((d): SheetRow => {
      const form = ctx.data['spirit-forms'].find((f) => f.id === d.form)?.name ?? d.form;
      return {
        key: `design-${d.id}`,
        name: d.name,
        line: `Spirit: ${d.name} · ${form}`,
        text: [
          `${form}.`,
          ...d.powers.map((id) => {
            const p = powers.find((x) => x.id === id);
            return p ? `${p.name}: ${p.text}` : id;
          }),
        ],
      };
    }),
  ];
}
