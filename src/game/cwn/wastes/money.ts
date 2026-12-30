// Paying in the wastes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Money, Currency):
// bullets and scrap at their worth, or credits from the crew's pockets where credits are taken.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { dollarValue } from '../../../rules/cwn/wastes.ts';
import { ammo, gain, onFoot, pack, present } from './party.ts';
import type { WastesContext } from './world.ts';

export type Payment = 'bullets' | 'scrap' | 'credits';

/** Pays a dollar price, or says why the crew can't. */
export function payFor(
  ctx: WastesContext,
  w: WastesWorld,
  dollars: number,
  pay: Payment,
): string | null {
  if (pay === 'credits') {
    const payers = present(w);
    const cash = payers.reduce((s, o) => s + o.cash, 0);
    if (cash < dollars) return `that's $${dollars}, and the crew has $${cash}`;
    let owed = dollars;
    w.crew = w.crew.map((o) => {
      if (!payers.includes(o)) return o;
      const paid = Math.min(o.cash, owed);
      owed -= paid;
      return { ...o, cash: o.cash - paid };
    });
    return null;
  }
  const price = ctx.content.currency[pay === 'bullets' ? 'bullet' : 'scrap'];
  const need = Math.ceil(dollars / price);
  const held = pay === 'bullets' ? ammo(w).bullets : pack(w).scrap;
  if (held < need)
    return `that's ${need} ${pay}, and the ${onFoot(w) ? 'party carries' : 'rig holds'} ${held}`;
  gain(w, pay, -need);
  return null;
}

/** Takes a garage's dollars for something sold: in scrap, and the rest in bullets. */
export function payOut(ctx: WastesContext, w: WastesWorld, dollars: number): void {
  const { currency } = ctx.content;
  const scrap = Math.floor(dollars / currency.scrap);
  gain(w, 'scrap', scrap);
  gain(w, 'bullets', Math.floor((dollars - scrap * currency.scrap) / currency.bullet));
}

/** What both purses are worth in dollars, for the running costs payFromStash pays. */
export function purseWorth(ctx: WastesContext, w: WastesWorld): number {
  const { away, stash } = w;
  return dollarValue(
    {
      bullets: stash.bullets + (away?.bullets ?? 0),
      scrap: stash.scrap + (away?.finds.scrap ?? 0),
    },
    ctx.content.currency,
  );
}

/**
 * Pays a running cost from the rig's stash, bullets first and then scrap, all or nothing (Sam's
 * calls: Currency, Living). True if it was paid. With the crew split, both purses pay, the rig's
 * first.
 */
export function payFromStash(ctx: WastesContext, w: WastesWorld, dollars: number): boolean {
  const { bullet, scrap } = ctx.content.currency;
  const { away, stash } = w;
  const bullets = Math.min(stash.bullets + (away?.bullets ?? 0), Math.ceil(dollars / bullet));
  const scraps = Math.ceil(Math.max(0, dollars - bullets * bullet) / scrap);
  if (scraps > stash.scrap + (away?.finds.scrap ?? 0)) return false;
  const rig = { bullets: Math.min(bullets, stash.bullets), scrap: Math.min(scraps, stash.scrap) };
  stash.bullets -= rig.bullets;
  stash.scrap -= rig.scrap;
  if (away) {
    away.bullets -= bullets - rig.bullets;
    away.finds.scrap -= scraps - rig.scrap;
  }
  return true;
}
