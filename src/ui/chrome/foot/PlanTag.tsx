import type { PlanIcon, PlanMark } from '../../../render/foot/foot-plans.ts';
import type { TeamMark } from '../../../render/foot/foot-marks.ts';
import type { FootScene, Box } from '../../../render/foot/foot-scene.ts';
import { fitName } from '../../../render/chip-name.ts';
import { textWidth } from './text-width.ts';

/** Each on a grid of 12, facing the crew, and unlike the shield of the cover someone has. */
const ICONS: Record<PlanIcon | TeamMark['icon'] | 'leader', string> = {
  // Three heads, a shield, one with someone inside it, an hourglass, and a flag.
  gang: 'M4 0h4v4H4zM3 5h6v7H3zM0 3h2v2H0zM0 6h2v6H0zM10 3h2v2h-2zM10 6h2v6h-2z',
  shield: 'M1 0h10v8h-1v2H8v1H7v1H5v-1H4v-1H2V8H1zM5 2v3H3v2h2v3h2V7h2V5H7V2z',
  shielded:
    'M1 0h10v8h-1v2H8v1H7v1H5v-1H4v-1H2V8H1zM2 1v6h1v2h2v1h2V9h2V7h1V1zM5 2h2v2H5zM4 5h4v3H4z',
  hold: 'M1 0h10v2h-1v2H9v1H8v2h1v1h1v2h1v2H1v-2h1V8h1V7h1V5H3V4H2V2H1zM4 2v1h1v1h2V3h1V2z',
  marked: 'M1 0h2v1h8v1h-1v2h1v2H3v6H1z',
  // Someone flat under a line of fire, one shot through the ground, and a fan of shots.
  pinned: 'M0 1h3v2H0zM5 1h3v2H5zM10 1h2v2h-2zM0 7h3v3H0zM4 7h6v1h2v3H4z',
  pin: 'M1 0h10v2H8v4h2v2H7v4H5V8H2V6h2V2H1z',
  suppress:
    'M0 5h4v2H0zM5 5h2v2H5zM9 5h3v2H9zM4 3h2V2h2V1h3v2H8v1H6v1H4zM4 7h2v1h2v1h3v2H8v-1H6V9H4z',
  shoot:
    'M3 2h6v1h1v6H9v1H3V9H2V3h1zM4 3v1H3v4h1v1h4V8h1V4H8V3zM5 0h2v2H5zM5 10h2v2H5zM0 5h2v2H0zM10 5h2v2h-2zM5 5h2v2H5z',
  rush: 'M0 6L5 1V4H12V8H5V11z',
  strike: 'M0 0h3l5 5 1-1 1 1-1 2 3 3-2 2-3-3-2 1-1-1 1-1-5-5z',
  magic: 'M5 0h2v3h1v1h1v1h3v2H9v1H8v1H7v3H5V9H4V8H3V7H0V5h3V4h1V3h1z',
  reload: 'M2 3h1V1h1v2h1v8H2zM7 3h1V1h1v2h1v8H7z',
  move: 'M4 1h2L3 6l3 5H4L1 6zM9 1h2L8 6l3 5H9L6 6z',
  cover: 'M4 0h4v4H4zM0 5h12v7H0zM1 7v1h4V7zM7 9v1h4V9z',
  spoiled: 'M3 0h6v1h1v4H9v1H7v2H5V4h2V3H5v2H2V1h1zM5 9h2v3H5z',
  // On a grid of 9, as small as it is drawn.
  leader:
    'M4 0h1v1h1v1h1v1h1v1h1v1H7V4H6V3H5V2H4v1H3v1H2v1H0V4h1V3h1V2h1V1h1zM4 4h1v1h1v1h1v1h1v1h1v1H7V8H6V7H5V6H4v1H3v1H2v1H0V8h1V7h1V6h1V5h1z',
};

export const PlanGlyph = ({ of }: { of: keyof typeof ICONS }) => (
  <svg
    class="foot-glyph"
    viewBox={of === 'leader' ? '0 0 9 9' : '0 0 12 12'}
    shape-rendering="crispEdges"
    aria-hidden="true"
  >
    <path fill="currentColor" fill-rule="evenodd" d={ICONS[of]} />
  </svg>
);

/** The tag's type size on each plate, and what its icon and edges take, in pixels (foot-plan.css). */
const TYPE = { full: 13, mid: 12.5, small: 11.4 };
const AROUND = { full: 28, mid: 26, small: 22 };

/** What the crew have in force, over a plate: the first in words where they fit, the rest by icon. */
export function TeamTag(props: {
  of: readonly TeamMark[];
  at: Box;
  room: FootScene['plate'];
  text: number;
}) {
  const { of, at, room, text } = props;
  const [first, ...rest] = of;
  if (!first) return null;
  const width = at.w - (AROUND[room] + rest.length * 17) * text;
  const fits = (words: string) => textWidth(words, TYPE[room] * text) <= width;
  const name = fitName(first.brief, fits);
  // Where not even a name fits beside the rest, the icons go alone.
  const short = rest.length > 0 && !fits(name) ? null : name;
  return (
    <span
      class={`foot-plan foot-team-tag foot-tag-${first.icon}`}
      style={{ top: -at.h, height: at.h, maxWidth: at.w }}
      data-box
    >
      <PlanGlyph of={first.icon} />
      {room !== 'small' && fits(first.tag) ? first.tag : short}
      {rest.map((m, i) => (
        <PlanGlyph key={i} of={m.icon} />
      ))}
    </span>
  );
}

/** What a foe means to do, over its plate: in words where they fit, else the icon and a name. */
export function PlanTag(props: { of: PlanMark; at: Box; room: FootScene['plate']; text: number }) {
  const { of, at, room, text } = props;
  const fits = (words: string) => textWidth(words, TYPE[room] * text) <= at.w - AROUND[room] * text;
  const words = room !== 'small' && fits(of.tag) ? of.tag : fitName(of.brief, fits);
  return (
    <span
      class={`foot-plan foot-plan-${of.icon}`}
      style={{ top: -at.h, height: at.h, maxWidth: at.w }}
      data-box
    >
      <PlanGlyph of={of.icon} />
      {words}
    </span>
  );
}
