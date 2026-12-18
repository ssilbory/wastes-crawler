// The rows of the crew page's Magic and Hacking tabs: who casts or hacks, and what the crew holds
// to study, link, or sell (vendor/cwn-srd/ 6.1.1, 6.2, 6.3, 6.4, 3.7, 4.1.3). Pure.
import type { Operator, WastesWorld } from '../data/schemas/cwn/index.ts';
import { artState, isGraced } from '../game/cwn/graced.ts';
import { deckOf } from '../game/cwn/hacking.ts';
import { isMage } from '../game/cwn/magic.ts';
import { isSummoner } from '../game/cwn/summoning.ts';
import { itemOf } from '../game/cwn/wastes/links.ts';
import { itemLabel } from '../game/cwn/wastes/magic-items.ts';
import { effortCap, effortLeft } from '../game/cwn/wastes/magic.ts';
import { summonEffortLeft, summonEffortMax } from '../game/cwn/wastes/spirits.ts';
import { pack, present } from '../game/cwn/wastes/party.ts';
import { siteHere } from '../game/cwn/wastes/sites.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { hackCrew, magicCrew } from './campaign-view.ts';
import { grimoireText, magicText } from './goods-view.ts';
import { dollars } from './money-text.ts';

export interface KitRow<Is> {
  key: string;
  name: string;
  line: string;
  text: string[];
  is: Is;
}

export type MagicRow = KitRow<
  | { kind: 'crew'; operator: Operator }
  | { kind: 'grimoire' }
  | { kind: 'item'; unknown: boolean; linked: boolean; elixir: boolean; wand: boolean }
>;

/** Casters and the strained, then magic items and grimoires. `who` would study or link them. */
export function magicRows(ctx: WastesContext, w: WastesWorld, who: string): MagicRow[] {
  const named = (id: string) => w.crew.find((o) => o.id === id)?.name ?? 'someone gone';
  const crew = magicCrew(w).map((o): MagicRow => {
    const strain = w.strain[o.id] ?? 0;
    const arts = isGraced(o) ? artState(ctx.data, o, ctx.rules.mods) : null;
    const parts = [
      o.name,
      isMage(o) && `Effort ${effortLeft(ctx, w, o)} of ${effortCap(ctx, w, o)}`,
      isSummoner(o) &&
        `Summoner Effort ${summonEffortLeft(ctx, w, o)} of ${summonEffortMax(ctx, o)}`,
      arts && `${Math.max(0, arts.points - arts.spent)} art points free`,
      strain > 0 && `${strain} System Strain`,
      w.infected.includes(o.id) && 'Infected',
    ];
    return {
      key: `crew-${o.id}`,
      name: o.name,
      line: parts.filter(Boolean).join(' · '),
      text: [],
      is: { kind: 'crew', operator: o },
    };
  });
  const items = pack(w).magic.map((m): MagicRow => {
    const item = itemOf(ctx, m.item);
    const name = itemLabel(ctx, m);
    const state = [
      m.charges !== null && m.identified && `${m.charges} charges`,
      m.linked && `linked to ${named(m.linked)}`,
    ].filter(Boolean);
    return {
      key: m.uid,
      name,
      line: [name, ...state].join(' · '),
      text: [
        ...(state.length > 0 ? [`${state.join(' · ')}.`] : []),
        ...(item && m.identified ? magicText(ctx, item) : []),
      ],
      is: {
        kind: 'item',
        unknown: !m.identified,
        linked: m.linked !== null,
        elixir: item?.kind === 'elixir',
        wand: item?.kind === 'wand' && m.identified,
      },
    };
  });
  const mage = present(w).find((o) => o.id === who && isMage(o));
  const { shifts } = ctx.rules.magic.treasure.grimoire;
  const grimoires = pack(w).grimoires.map((g): MagicRow => {
    const name = `Grimoire of ${ctx.data.spells.find((s) => s.id === g.spell)?.name ?? g.spell}`;
    const read = mage ? [`${mage.name}: ${g.studied[who] ?? 0} of ${shifts} shifts`] : [];
    return {
      key: g.uid,
      name,
      line: [name, ...read].join(' · '),
      text: [...read, ...grimoireText(ctx, g.spell)],
      is: { kind: 'grimoire' },
    };
  });
  return [...crew, ...items, ...grimoires];
}

export type HackRow = KitRow<
  { kind: 'crew'; operator: Operator } | { kind: 'paydata'; at: number; takes: PaydataPay[] }
>;
type PaydataPay = 'scrap' | 'bullets' | 'credits';

/** Who hacks, then the paydata, with what each can be sold for here. */
export function hackRows(ctx: WastesContext, w: WastesWorld): HackRow[] {
  const services = siteHere(ctx, w)?.services;
  const takes: PaydataPay[] = [
    ...(services?.trade ? (['scrap', 'bullets'] as const) : []),
    ...(services?.credits ? (['credits'] as const) : []),
  ];
  return [
    ...hackCrew(ctx, w).map((o): HackRow => {
      const deck = deckOf(ctx.data, o)?.name ?? 'no deck';
      const access = `Access ${w.access[o.id] ?? 0} today`;
      return {
        key: `crew-${o.id}`,
        name: `${o.name}: ${deck}`,
        line: `${o.name} · ${deck} · ${access}`,
        text: [],
        is: { kind: 'crew', operator: o },
      };
    }),
    ...pack(w).paydata.map((p, at): HackRow => {
      const name = `Paydata from ${p.site}`;
      return {
        key: `paydata-${at}`,
        name,
        line: `${name} · ${dollars(p.value)}`,
        text: [
          `Worth ${dollars(p.value)}.`,
          ...(takes.length === 0 ? ['Sold at trade posts and city gates.'] : []),
        ],
        is: { kind: 'paydata', at, takes },
      };
    }),
  ];
}
