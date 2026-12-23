// The pixel view's scene (docs/presentation-plan.md, V8): the same panels the vector view draws,
// laid into one frame far to near, surfaces textured and what stands among them as sprites, then a
// pending encounter's foes in front of all. shade.ts lights it.
import type { Panel } from '../dungeon-panel.ts';
import type { PortraitFigure } from '../encounter-portrait.ts';
import { LightField, castShadow, groundFoe, scatter } from './light-field.ts';
import { drawSurface, newFrame, type Frame } from './frame.ts';
import {
  drawSprite,
  foeSprite,
  furnitureSprite,
  occupantSprites,
  trapSprite,
  type Rasterize,
} from './sprites.ts';

export function renderScene(
  panels: readonly Panel[],
  foes: readonly PortraitFigure[],
  raster: Rasterize,
): Frame {
  const f = newFrame();
  const field = new LightField(f.mat.length);
  f.field = field;
  const shadow = (piece: { x: number; y: number; size: number }) =>
    castShadow(f, field, piece.x + piece.size / 2, piece.y + (piece.size * 46) / 48, piece.size);
  for (const p of panels) {
    if (p.furniture) {
      shadow(p.furniture);
      drawSprite(f, furnitureSprite(p, f), raster);
    } else if (p.occupant) {
      p.occupant.pieces.forEach(shadow);
      for (const s of occupantSprites(p, f)) drawSprite(f, s, raster);
    } else {
      drawSurface(f, p);
      if (p.trap) drawSprite(f, trapSprite(p, f), raster);
    }
  }
  const illustrated = foes.some((foe) => foe.portrait);
  for (const foe of foes) {
    if (foe.motion !== 'hover') {
      // The illustrated overlay aligns the feet to the box bottom. Sprites stand at 46 of 48.
      const cx = foe.x + foe.size / 2;
      const feet = foe.y + (illustrated ? foe.size : (foe.size * 46) / 48);
      castShadow(f, field, cx, feet, foe.size);
      if (foe.campaign === 'fantasy') groundFoe(f, field, cx, feet, foe.size);
    }
    if (!illustrated) drawSprite(f, foeSprite(foe, f), raster);
  }
  scatter(f, field);
  return f;
}
