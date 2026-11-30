// Paying in the wastes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Money, Currency):
// bullets and scrap at their worth, or credits from the crew's pockets where credits are taken.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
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
    const cash = w.crew.reduce((s, o) => s + o.cash, 0);
    if (cash < dollars) return `that's $${dollars}, and the crew has $${cash}`;
    let owed = dollars;
    w.crew = w.crew.map((o) => {
      const paid = Math.min(o.cash, owed);
      owed -= paid;
      return { ...o, cash: o.cash - paid };
    });
    return null;
  }
  const price = ctx.content.currency[pay === 'bullets' ? 'bullet' : 'scrap'];
  const need = Math.ceil(dollars / price);
  if (w.stash[pay] < need) return `that's ${need} ${pay}, and the rig holds ${w.stash[pay]}`;
  w.stash[pay] -= need;
  return null;
}

/**
 * Pays a running cost from the rig's stash, bullets first and then scrap, all or nothing (Sam's
 * calls: Currency, Living). True if it was paid.
 */
export function payFromStash(ctx: WastesContext, w: WastesWorld, dollars: number): boolean {
  const { bullet, scrap } = ctx.content.currency;
  const bullets = Math.min(w.stash.bullets, Math.ceil(dollars / bullet));
  const scraps = Math.ceil(Math.max(0, dollars - bullets * bullet) / scrap);
  if (scraps > w.stash.scrap) return false;
  w.stash.bullets -= bullets;
  w.stash.scrap -= scraps;
  return true;
}
