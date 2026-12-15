import type { WastesContent } from '../../../../src/data/schemas/cwn/index.ts';
import type { WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { nth } from '../combat/helpers.ts';
import { tiny, tinyCtx } from './helpers.ts';

/** The tiny map with a settlement at 3,1 that has everything, and a +50% markup. */
const map = nth(tiny.maps, 0);
export const townContent: WastesContent = {
  ...tiny,
  maps: [
    {
      ...map,
      markup: 50,
      sites: [
        ...map.sites,
        {
          id: 'town',
          name: 'Town',
          kind: 'settlement',
          col: 3,
          row: 1,
          services: {
            fuel: true,
            credits: false,
            workshop: { rentPerDay: 500 },
            trade: { weapons: 4, armor: 2, gear: 3, decks: 1, deckMaxCost: 500, restrictedOdds: 1 },
            doc: { name: 'Doc', skill: 2, tools: 0, cyberStock: 80, rentPerDay: 500 },
            codesmith: true,
          },
        },
      ],
    },
    nth(tiny.maps, 1),
  ],
};
export const townCtx: WastesContext = { ...tinyCtx, content: townContent };
