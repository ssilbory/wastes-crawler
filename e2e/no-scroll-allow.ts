/**
 * Screens that may still scroll, each with the pull request that will clear it: that one converts
 * the screen, adds its walk to no-scroll.spec.ts, and takes its line out. `stopgap` names the
 * scrolling rules added only so nothing was out of reach meanwhile, to be deleted with it.
 *
 * 6 setup and editors in both games.
 *
 * One entry to a line, in order, so that pull requests side by side merge cleanly.
 */
export const STILL_SCROLLS: Readonly<Record<string, { pr: number; stopgap?: readonly string[] }>> =
  {
    'arena-setup': { pr: 6 },
    'builder-fantasy': { pr: 6 },
    'characters-list': { pr: 6 },
    'chrome-builder': { pr: 6 },
    'chrome-new-campaign': { pr: 6 },
    'chrome-operators': { pr: 6, stopgap: ['.builder.chrome-list'] },
    'chrome-save-slots': { pr: 6 },
    'chrome-skirmish-setup': { pr: 6, stopgap: ['.builder.chrome-list'] },
    'level-editor': { pr: 6 },
    'map-editor': { pr: 6 },
    'world-start': { pr: 6 },
  };
