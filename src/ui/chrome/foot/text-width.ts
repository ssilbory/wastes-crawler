let pen: CanvasRenderingContext2D | null = null;

/** How wide a name is in the game's own type, `px` high, in bold. */
export function textWidth(text: string, px: number): number {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return 0;
  pen.font = `600 ${px}px 'IBM Plex Sans', system-ui, sans-serif`;
  return pen.measureText(text).width;
}
