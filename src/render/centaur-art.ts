// A centaur's lower half and the marks on its head (docs/presentation-plan.md, F8b): one of each
// for the beast its portrait shows. The body faces left in the 48 by 48 box of figure-art.ts,
// standing on y = 46; the head marks sit about a person's head, before RIDER moves that half.
import type { Face } from '../data/schemas/index.ts';
import type { Part } from './figure-art.ts';

const fill = (d: string): Part => ({ kind: 'fill', d });
const line = (d: string, width = 2): Part => ({ kind: 'line', d, width });
const cut = (d: string, width = 1.4): Part => ({ kind: 'cut', d, width });

export type CentaurBeast = Extract<Face, 'deer' | 'goat' | 'lion' | 'bison'>;

interface CentaurArt {
  body: Part[];
  /** Hair behind the face. */
  mane: Part[];
  /** Horns, ears and beard, which show past a hood or a helm. */
  marks: Part[];
}

export const CENTAURS: Record<CentaurBeast, CentaurArt> = {
  /** Slight, on long thin legs, with branching antlers and a raised scut. */
  deer: {
    body: [
      fill('M40,24L45,15.5L47.5,21L43,27Z'),
      fill(
        'M11,27Q11,21.5 16,21.5L37,21.5Q42.5,21.5 43,26L41,31Q37,32.5 33,29.5Q27,31 20,32.5Q11,33.5 11,27Z',
      ),
      line('M14,31L12.6,38L13.6,46M19.4,31L20.6,38L19.2,46', 2.1),
      line('M35.6,29L38.6,36.6L36,46M40.8,28L44.4,36L42.4,46', 2.1),
    ],
    mane: [],
    marks: [
      line('M21.4,5Q15.6,3 15,-4.6M16.6,0.6L10.6,-0.6M26.6,5Q32.4,3 33,-4.6M31.4,0.6L37.4,-0.6', 2),
      fill('M20,7.4L12.8,5.4L15,9.8L20.4,10.6ZM28,7.4L35.2,5.4L33,9.8L27.6,10.6Z'),
      cut('M20.6,8.8H22.4M25.6,8.8H27.4', 1.8),
    ],
  },
  /** A shaggy barrel on short legs, with tall back-swept horns and a chin tuft. */
  goat: {
    body: [
      fill('M41,24.6L46.4,18L47.4,25L43.6,28Z'),
      fill(
        'M10,27Q10,21.5 16,21.5L38,21.5Q44,22 44,28L43.6,34L41,37L38,34L35,38.4L31.6,34.6L28.4,39L25,34.8L22,38.4L19,35L15,37.4Q10,33 10,27Z',
      ),
      line('M14.6,33V46M20.4,34V46M35.4,33V46M41,33V46', 3.2),
      cut('M12,42.6H23M33,42.6H43.6'),
    ],
    mane: [],
    marks: [
      fill('M19.6,6.4Q13.4,1.6 14.6,-5.4Q17.6,-0.6 23.4,2.8Z'),
      fill('M28.4,6.4Q34.6,1.6 33.4,-5.4Q30.4,-0.6 24.6,2.8Z'),
      fill('M20,8.4L14.4,12.6L19.8,12Z'),
      fill('M28,8.4L33.6,12.6L28.2,12Z'),
      cut('M21,13.6L24,20.6L27,13.6'),
      cut('M20.6,8.8H22.4M25.6,8.8H27.4', 1.8),
    ],
  },
  /** Long and low on heavy paws, maned, with a tufted tail held high. */
  lion: {
    body: [
      line('M42.6,26Q49.6,28 48,20Q46.8,15 49,11', 2),
      fill('M46,11.6L49.4,5.6L52,11L49.6,14.4Z'),
      fill(
        'M9.4,26.6Q10,21 16,21L36,22.6Q43.6,22.4 44,28L42.6,33Q38,35 34,31L23,31Q17,34.6 11,32Z',
      ),
      fill('M11,30H17.4L16.4,41.6L17.4,46H8.6L9.4,43L12,42Z'),
      fill('M18.4,30H24L22.8,41.6L23.8,46H15.8L18.8,42Z'),
      fill('M34,29H40.6L39.6,36L37.6,41L38.6,46H29.8L30.6,43L33.4,42L35.4,36Z'),
      fill('M38.6,29H44L44.6,37L42.6,41L43.8,46H36.4L39,42L40.4,36Z'),
    ],
    mane: [
      fill(
        'M24,-2.4L28,0L33,1.4L33.4,6.4L36,10.6L33,14.6L31.6,19.4L24,21.4L16.4,19.4L15,14.6L12,10.6L14.6,6.4L15,1.4L20,0Z',
      ),
    ],
    marks: [
      cut('M19,5Q17.6,14.4 24,15.4Q30.4,14.4 29,5', 1.6),
      fill('M14.6,3.4Q14,-2 19.6,-1.2L20.4,2.4ZM33.4,3.4Q34,-2 28.4,-1.2L27.6,2.4Z'),
      cut('M21,8.6H22.8M25.2,8.6H27', 1.8),
      cut('M24,11.4V13', 2),
    ],
  },
  /** A great hump over a shaggy chest and short legs, with thick horns and a full beard. */
  bison: {
    body: [
      line('M44.4,25.6Q49,30 47.6,36.6', 1.8),
      fill('M46,35.4H49.4L48.6,41H46.4Z'),
      fill(
        'M7.4,28Q7.4,19 15,16.4Q25,10 31.4,17L38,22Q45,23 45,29L44,35H38L35,37.4H23L19.6,41L16.4,38L12.6,41.6L10,37Q7.4,34 7.4,28Z',
      ),
      line('M13.6,36V46M20.4,36V46M35.6,33V46M41.4,33V46', 4),
      cut('M11.4,43H22.8M33.4,43H43.8'),
    ],
    mane: [],
    marks: [
      fill('M20.4,8.8Q11.6,10.4 11.8,-1.4Q15,4.6 21,4.6Z'),
      fill('M27.6,8.8Q36.4,10.4 36.2,-1.4Q33,4.6 27,4.6Z'),
      fill('M18.4,10Q18,18 24,22.6Q30,18 29.6,10Z'),
      cut('M18,13Q18.6,19.6 24,23.4Q29.4,19.6 30,13'),
      cut('M20.4,8.8H22.4M25.6,8.8H27.6', 1.8),
    ],
  },
};

/** The beast of a head a portrait draws: the deer's for any that isn't a centaur's. */
export const centaurBeast = (face?: Face): CentaurBeast =>
  face && face in CENTAURS ? (face as CentaurBeast) : 'deer';
