import { MarkerFigureSchema } from '../../data/schemas/index.ts';
import { RIDDEN_ART } from '../../render/mount-art.ts';

/** The party's marker on each animal it rides, outlined as in the stable, with a cloaked rider. */
export function RiderArt() {
  return (
    <>
      {MarkerFigureSchema.options.map((figure) => {
        const shapes = () =>
          RIDDEN_ART[figure].map((l) => <path key={l.d} fill={l.fill} d={l.d} transform={l.at} />);
        return (
          <symbol key={figure} id={`hi-${figure}`} viewBox="0 0 20 20">
            <g transform="translate(0 5.8) scale(.357)">
              <g stroke="#240f0c" stroke-width="3.4" stroke-linejoin="round">
                {shapes()}
              </g>
              {shapes()}
            </g>
            <g
              transform="translate(2.6 .4) scale(.88)"
              stroke="#240f0c"
              stroke-linejoin="round"
              stroke-width="1.3"
            >
              <path
                fill="#e33526"
                d="M3 12L4.5 5.5Q5 1.5 8.5 1Q11.5 2 10.5 5.5L12 8.5L9.5 9L10 12.5Q6 10.5 3 12Z"
              />
              <path fill="#ffcb7b" d="M7.5 4L11 3.5L10 6.5L7.5 6Z" />
            </g>
          </symbol>
        );
      })}
    </>
  );
}
