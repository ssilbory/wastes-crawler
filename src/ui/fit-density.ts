/**
 * Sets `data-<name>` on the box to the fullest of `steps` with which everything in it fits, as
 * `fits` measures it, or to the last of them. Only CSS reads it, so nothing is drawn anew.
 */
export function fitDensity(
  box: HTMLElement,
  name: string,
  steps: readonly string[],
  fits: (box: HTMLElement) => boolean,
): void {
  for (const step of steps) {
    box.dataset[name] = step;
    if (fits(box)) return;
  }
}
