// The town's tabs (docs/rules-adaptation.md, Towns in Phase 6a): which the gates, a siege and the
// window leave, and which has something to act on. Pure.
import type { World } from '../game/world/types.ts';
import type { PageTab } from './campaign-view.ts';

const PLACES = {
  quests: 'Quests',
  services: 'Inn and healer',
  shop: 'Shop',
  stable: 'Stable',
  tavern: 'Tavern',
  training: 'Training',
  workshop: 'Workshop',
  craftsman: 'Craftsman',
  alchemist: 'Alchemist',
  wizard: 'Wizard',
  travel: 'Coaches',
  arena: 'Arena',
} as const;
type Place = keyof typeof PLACES;
export type TownTab = Place | 'town' | 'siege';

/**
 * How the town takes the party in: freely; held, with only its inn and shop (Sieges: A held
 * settlement); shut, in a realm that shuts held ones (Sam's call: the Wastes); or `lost`, with the
 * tavern the one way on until someone is recruited (town.ts, wipe).
 */
export type Welcome = 'open' | 'held' | 'shut' | 'lost';

const OPEN: Record<Welcome, readonly Place[]> = {
  open: Object.keys(PLACES) as Place[],
  held: ['services', 'shop'],
  shut: [],
  lost: ['tavern'],
};

/**
 * The tabs, in order. `small` puts the town's picture, news and party on one of their own, where
 * the bar has no room for them; `siege` is what there is to do about one.
 */
export function townTabs(
  welcome: Welcome,
  siege: string | null,
  small: boolean,
): PageTab<TownTab>[] {
  return [
    ...(small ? [{ key: 'town' as const, label: 'Town', due: null }] : []),
    ...(siege ? [{ key: 'siege' as const, label: 'Siege', due: siege }] : []),
    ...OPEN[welcome].map((key) => ({ key, label: PLACES[key], due: null })),
  ];
}

/**
 * The tab to show: the one asked for, or the first that `welcome` has to offer. Where the town's
 * news has a tab, that comes before all but a lost party's tavern, as it warns of a town held.
 */
export function shownTab(tabs: readonly PageTab<TownTab>[], asked: TownTab): TownTab | null {
  const has = (key: TownTab) => tabs.some((t) => t.key === key);
  if (has(asked)) return asked;
  if (has('town') && !has('tavern')) return 'town';
  return tabs.find((t) => t.key in PLACES)?.key ?? tabs.at(-1)?.key ?? null;
}

/** A tab's own tabs, in the order named; false leaves one out. */
export const subTabs = <K extends string>(
  names: Readonly<Record<K, string | false>>,
): PageTab<K>[] =>
  (Object.keys(names) as K[]).flatMap((key) => {
    const label: string | false = names[key];
    return label ? [{ key, label, due: null }] : [];
  });

/** The tab for what was ordered, while there is any, with a dot once some of it is ready. */
export const ordersTab = (orders: readonly { ready: boolean }[]): PageTab<'orders'>[] =>
  orders.length === 0
    ? []
    : [
        {
          key: 'orders',
          label: 'Ordered',
          due: orders.some((o) => o.ready) ? 'ready to collect' : null,
        },
      ];

type TavernTab = 'party' | 'faces' | 'lost' | 'hirelings' | 'rumors';

/** The tavern's own tabs: with no one left, the new faces come first. */
export const tavernTabs = (w: World): PageTab<TavernTab>[] =>
  subTabs({
    party: w.members.length + w.benched.length > 0 && 'Party',
    faces: 'New faces',
    lost: w.lost.length > 0 && 'Lost',
    hirelings: 'Hirelings',
    rumors: 'Rumors',
  }).map((t) =>
    t.key === 'hirelings' && w.deadShares.length > 0 ? { ...t, due: 'a share owed' } : t,
  );
