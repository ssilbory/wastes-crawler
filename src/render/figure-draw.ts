// A fight slot's figure as drawing data: its parts and its transform (docs/presentation-plan.md,
// V3). Ties the figure chosen in figure-view.ts to the art in figure-art.ts and monster-art.ts.
import { VIEW_WIDTH } from './dungeon-geometry.ts';
import { fighterParts } from './fighter-art.ts';
import { figureTransform, personParts, type Part } from './figure-art.ts';
import type { FigureView } from './figure-view.ts';
import { monsterParts, PROFILE, UPRIGHT } from './monster-art.ts';

/**
 * How far, in a piece's 48-unit box, its body is shifted against itself to find its lit and
 * shaded edges (V7). The lit edge is on the side away from the shift.
 */
export const RELIEF = 1.6;

/** A shift as [x, y]: the lit edge faces the other way. */
export type Relief = [number, number];

/** In a fight, light falls from the upper left. */
export const FIGHT_LIGHT: Relief = [RELIEF, RELIEF];

/**
 * In the first-person view the party's light is held up in the middle of the corridor: a piece
 * standing at `cx` (view pixels) is lit on its top and on the side toward the middle, the more so
 * the further aside it stands.
 */
export function lightFrom(cx: number): Relief {
  const aside = Math.max(-1, Math.min(1, (cx - VIEW_WIDTH / 2) / (VIEW_WIDTH / 2)));
  return [Number((aside * RELIEF).toFixed(2)), RELIEF * 0.6];
}

/**
 * Whether a piece at `cx` (view pixels) turns to face the middle of the corridor: beasts are
 * drawn facing left, so those left of the middle turn round.
 */
export const facesMiddle = (cx: number) => cx < VIEW_WIDTH / 2 - 0.5;

export interface FigureDrawing {
  parts: Part[];
  transform: string;
  /** The shift that finds its lit and shaded edges; none for a figure that is down. */
  relief: Relief | null;
}

/**
 * A figure's parts, transform, and relief. `mirror` turns one drawn from the side to face right (one
 * that faces the viewer is left as it is); its light turns with it.
 */
export function drawFigure(
  v: FigureView,
  down: boolean,
  {
    light = FIGHT_LIGHT,
    mirror = false,
    fight = false,
  }: {
    light?: Relief;
    mirror?: boolean;
    fight?: boolean;
  } = {},
): FigureDrawing {
  const parts = fight
    ? fighterParts(v)
    : v.kind === 'person'
      ? personParts(v)
      : monsterParts(v.shape);
  const upright = v.kind === 'person' || UPRIGHT.has(v.shape);
  const turned = mirror && (!upright || (v.kind === 'monster' && PROFILE.has(v.shape)));
  // A small rider still sits on a full-size mount.
  const mounted = fight && v.kind === 'person' && v.mount && !down;
  const transform = mounted ? '' : figureTransform(v, down, upright);
  return {
    parts,
    transform: turned ? `translate(48,0) scale(-1,1) ${transform}` : transform,
    // A fallen figure lies flat in its own shadow.
    relief: down ? null : turned ? [-light[0], light[1]] : light,
  };
}
