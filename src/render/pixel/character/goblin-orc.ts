// Goblin and orc hair, laid over their heads. a-d shade the hair from dark to
// light, x-z the horns, and the rest is as in heads.ts.
import type { Layer } from './heads.ts';

export const GOBLIN: Layer[] = [
  // Topknot
  {
    x: 10,
    y: 0,
    rows: [
      '.kkdcccabk.',
      'kccdccbabak',
      '.kcdcbbaaak',
      '.kbbdbaaaak',
      '..kbdaaaak.',
      '...baabkk..',
      '....aa.....',
    ],
  },
  // Crest
  {
    x: 10,
    y: 0,
    rows: [
      '...k..kck...',
      '..kdkkcbk...',
      '..kdccabkkk.',
      '.kkdccabbaak',
      'kcccdbabbaak',
      '.kbbdbabaak.',
      '.kbbdbaaaak.',
      '..kbdaaaak..',
      '...kaaaak...',
      '....kaaak...',
      '.....kkk....',
    ],
  },
  // Thin on top, lank at the sides
  {
    x: 6,
    y: 3,
    rows: [
      '.......c...b........',
      '.......c..b.........',
      '....kk........kk....',
      '...kcbk......kcck...',
      '..kcck........kcbk..',
      '.kdcbk........kcbk..',
      '.kdck..........kbak.',
      '.kdck..........kbak.',
      'kcdck..........kbaak',
      'kcdbk..........kbaak',
      'kcdbk..........kbaak',
      'kcdbk..........kaaak',
      'kbdk...........kaaak',
      'kbdak..........kaaak',
      'kbdak..........kaak.',
      '.kkak..........kak..',
      '...k............k...',
    ],
  },
];

export const ORC: Layer[] = [
  // Topknot over shaved sides
  {
    x: 10,
    y: 0,
    rows: [
      '.kdccccbbak.',
      '..kaabbaak..',
      '.kkkkkkkkkk.',
      'kccdcbbbaaak',
      'kbdbbbbaaaak',
      'kbdbbkkaaaak',
      '.kkkk..kkkk.',
    ],
  },
  // Braids
  {
    x: 3,
    y: 0,
    rows: [
      '.........kkkkkkkk.........',
      '........kddcaccbbk........',
      '.......kddccaccbbbk.......',
      '.....kkdcccckcbbbbbk......',
      '....kccdcccckkbbbbaak.....',
      '....kccdcckk..kkbaaaak....',
      '....kbdbkk......kkaaak....',
      '....kbdk..........kaak....',
      '....kbk............kak....',
      '..k..k..............k.kk..',
      '.kdkk................kbbk.',
      'kddbak..............kccbak',
      'kcbkak..............kbbkak',
      '.kkck................kkbk.',
      '.kdcbk...............kcbak',
      'kbkbak...............kkkak',
      '.kdkk................kbbkk',
      'kddbak..............kccbak',
      'kcbkak..............kbbkak',
      '.kkck................kkbk.',
      '.kdcbk...............kcbak',
      'kbkbak...............kkkak',
      '.kdkk................kbbkk',
      'kddbak..............kccbak',
      'kcbaak..............kbbaak',
      '.kaak................kaak.',
      '..kk..................kk..',
    ],
  },
  // Bald with a bristling jaw
  {
    x: 5,
    y: 15,
    rows: [
      '..k................k..',
      '.kdk..............kak.',
      'kddk.............kaaak',
      'kdddk............kaaak',
      'kccdk............kaaak',
      '.kcck............kaak.',
      '.kccdWkkkkkkkk5Wkaaak.',
      '.kccdkkkk....kkkkaaak.',
      '..kbbdbdbkkkkaaaaaak..',
      '..kbbdbdbbaaaaaaaaak..',
      '...kbbbbdaaaaaaaaak...',
      '....kaaadaaaaaaaak....',
      '.....kkadaaaaaakk.....',
      '.......kkkkkkkk.......',
    ],
  },
  // Ridge
  {
    x: 11,
    y: 0,
    rows: [
      '..kdbcabk.',
      '.kdcbcabk.',
      'kddcbbabak',
      '.kdcbbaaak',
      '.kcdbbaak.',
      '.kbdbbaak.',
      '.kbdbaaak.',
      '.kbdbaaak.',
      '..kabakk..',
      '...kkk....',
    ],
  },
];
