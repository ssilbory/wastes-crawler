// A fighter's commands as the fight screen offers them: in tabs by kind, the attacks by the weapon
// they are made with, and each held spell and potion as an order of its own. Pure; what may be
// done, and to whom, is src/game/combat/commands.ts's to say.
import type { Choice, Command } from '../game/combat/commands.ts';
import type { Attack, Battle, Combatant } from '../game/combat/types.ts';
import { whyIdle } from './fight-reach.ts';

export type OrderTab = 'fight' | 'spells' | 'arts' | 'items';

export const TAB_NAMES: Record<OrderTab, string> = {
  fight: 'Fight',
  spells: 'Spells',
  arts: 'Arts',
  items: 'Items',
};

export interface Order {
  key: string;
  tab: OrderTab;
  /** The weapon it is given with (weaponsOf); none for an order that needs no weapon. */
  weapon?: string;
  name: string;
  /** A few words under the name. */
  note?: string | undefined;
  /** The System Strain it risks or takes: never cut short. */
  cost: string;
  /** Null for an attack with no one to strike: shown, and never given. */
  command: Command | null;
}

const COST = / \(([^()]*(?:System Strain|overcast)[^()]*)\)/g;

/** A label without the strain it warns of, and that warning. */
export function splitCost(label: string): { name: string; cost: string } {
  const cost = [...label.matchAll(COST)].map((m) => m[1]).join(', ');
  return { name: label.replace(COST, ''), cost };
}

type Armed = Pick<Combatant['attacks'][number], 'id' | 'name'>;

const weaponKey = (a: Armed) => `${a.id}:${a.name}`;

/** Each weapon once, however many ways it strikes. */
export function weaponsOf(actor: Combatant): { key: string; name: string }[] {
  const byKey = new Map(actor.attacks.map((a) => [weaponKey(a), a.name]));
  return [...byKey].map(([key, name]) => ({ key, name }));
}

function tabOf(b: Battle, { key }: Command): OrderTab {
  if (key.startsWith('magic:')) {
    const magic = b.data.content.combatMagic.find((m) => `magic:${m.id}` === key);
    return magic?.source === 'art' ? 'arts' : 'spells';
  }
  if (['bind', 'howl', 'shift'].includes(key)) return 'arts';
  return ['invoke', 'potion', 'gear'].includes(key) ? 'items' : 'fight';
}

/** What is left of a choice's label once the thing it uses has been picked: whom it is used on. */
function onWhom(actor: Combatant, choice: Choice, used: string): string {
  return choice.label.slice(used.length).replace(/^(: | to )/, '') || actor.name;
}

/** A command that covers several held spells or potions, as an order for each. */
function usedOrders(actor: Combatant, c: Command): Order[] {
  const orders = new Map<string, Order & { command: Command }>();
  for (const choice of c.choices) {
    const of = choice.of as NonNullable<Choice['of']>;
    const key = `${c.key}/${of.key}`;
    const order = orders.get(key) ?? {
      key,
      tab: 'items',
      name: of.spell ?? of.item,
      note: of.spell && of.item,
      // A spell's own strain is the same whoever it is cast on.
      cost: [...choice.label.matchAll(COST)]
        .map((m) => m[1] as string)
        .filter((text) => text.includes(' per '))
        .join(', '),
      command: { ...c, key, label: of.spell ?? of.item, choices: [] },
    };
    const used = of.spell ? `${of.item}: ${of.spell}` : of.item;
    order.command.choices.push({ ...choice, label: onWhom(actor, choice, used) });
    orders.set(key, order);
  }
  return [...orders.values()];
}

/**
 * Every order the fighter has, each in one tab. Each weapon's attack always stands first, greyed
 * out while it has no one to strike.
 */
export function ordersOf(b: Battle, actor: Combatant, commands: readonly Command[]): Order[] {
  const attacks: Order[] = [];
  const rest: Order[] = [];
  for (const c of commands) {
    const [kind, index] = c.key.split(':');
    const attack = kind === 'attack' || kind === 'smite' ? actor.attacks[Number(index)] : undefined;
    if (attack) {
      const thrown = attack.mode === 'thrown';
      const name = kind === 'attack' ? (thrown ? 'Throw' : 'Attack') : 'Smite';
      const note = kind === 'smite' && thrown ? 'thrown' : undefined;
      const weapon = weaponKey(attack);
      attacks.push({ key: c.key, tab: 'fight', weapon, name, note, cost: '', command: c });
    } else if (c.choices.some((ch) => ch.of)) rest.push(...usedOrders(actor, c));
    else rest.push({ key: c.key, tab: tabOf(b, c), ...splitCost(c.label), command: c });
  }
  // In Wind Walking's mist there is nothing to strike with.
  const armed = actor.misted ? [] : weaponsOf(actor);
  return [
    ...armed.flatMap(({ key }): Order[] => {
      const own = attacks.filter((o) => o.weapon === key);
      const uses = actor.attacks.filter((a) => weaponKey(a) === key);
      const use = uses.find((a) => a.mode !== 'thrown') ?? (uses[0] as Attack);
      const name = use.mode === 'thrown' ? 'Throw' : 'Attack';
      if (own.some((o) => o.name === name)) return own;
      const idle = { key: `idle:${key}`, tab: 'fight' as const, weapon: key, name, cost: '' };
      return [{ ...idle, note: whyIdle(b, actor, use), command: null }, ...own];
    }),
    ...rest,
  ];
}

/** The tabs with an order in them. */
export const tabsOf = (orders: readonly Order[]): OrderTab[] =>
  (Object.keys(TAB_NAMES) as OrderTab[]).filter((tab) => orders.some((o) => o.tab === tab));

/** A tab's orders, those with a weapon only for the one in hand. */
export const ordersIn = (orders: readonly Order[], tab: OrderTab, weapon: string | undefined) =>
  orders.filter((o) => o.tab === tab && (o.weapon === undefined || o.weapon === weapon));
