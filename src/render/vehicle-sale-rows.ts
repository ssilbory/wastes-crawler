// The new vehicles a garage sells, a row each, with its numbers, why it can't be bought, and what to
// know first (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.9.0). Pure.
import type { Vehicle, WastesWorld } from '../data/schemas/cwn/index.ts';
import { modelOf } from '../game/cwn/wastes/chassis.ts';
import type { Payment } from '../game/cwn/wastes/money.ts';
import { vehicleOffers } from '../game/cwn/wastes/vehicle-sale.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { sentence } from './job-view.ts';
import { dollars } from './money-text.ts';

export interface SaleRow {
  key: string;
  model: Vehicle['id'];
  name: string;
  /** "For sale: Car · $5,000", then why it can't be bought. */
  line: string;
  price: string;
  numbers: { name: string; value: string }[];
  text: string[];
  /** Why it can't be bought now, as a sentence, or null. */
  problem: string | null;
  /** What to say before it's bought, or null. */
  warning: string | null;
}

const STRANDS =
  'No one is free to drive it, and the convoy can’t tow any more. The rig can’t move until enough vehicles have drivers, or are left behind or sold.';

/** The garage's vehicles for sale, for the payment picked; none with no garage here. */
export function saleRows(ctx: WastesContext, w: WastesWorld, pay: Payment): SaleRow[] {
  return vehicleOffers(ctx, w, pay).map(({ model, stats, fuel, dollars: cost, ...offer }) => {
    const { name, description } = modelOf(ctx, { model });
    const price = dollars(cost);
    const numbers = {
      Speed: stats.speed,
      Armor: stats.armor,
      HP: stats.hp,
      Seats: stats.crew,
      Hardpoints: stats.hardpoints,
      Power: stats.power,
      Mass: stats.mass,
      Tank: `${fuel} fuel`,
    };
    return {
      key: `sale-${model}`,
      model,
      name: `New ${name}`,
      line: `For sale: ${name} · ${price}${offer.problem ? ` · ${offer.problem}` : ''}`,
      price,
      numbers: Object.entries(numbers).map(([n, value]) => ({ name: n, value: `${value}` })),
      text: [
        'New and bare: no fittings, guns, or mods. It comes with a full tank and no driver.',
        description,
      ],
      problem: offer.problem && sentence(offer.problem),
      warning: offer.strands ? STRANDS : null,
    };
  });
}
