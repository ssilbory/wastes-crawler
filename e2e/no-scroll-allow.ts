/**
 * Screens that may still scroll, each with the pull request that will clear it: that one converts
 * the screen, adds its walk to no-scroll.spec.ts, and takes its line out. `stopgap` names the
 * scrolling rules added only so nothing was out of reach meanwhile, to be deleted with it.
 *
 * 2 Chrome fights and network. 3 Chrome campaign. 4 fantasy town, party screens, and windows.
 * 5 fantasy fights. 6 setup and editors in both games.
 *
 * One entry to a line, in order, so that pull requests side by side merge cleanly.
 */
export const STILL_SCROLLS: Readonly<Record<string, { pr: number; stopgap?: readonly string[] }>> =
  {
    'app-menu': { pr: 4 },
    'arena-fight': { pr: 5 },
    'arena-setup': { pr: 6 },
    'arena-spectator': { pr: 5 },
    'builder-fantasy': { pr: 6 },
    'characters-list': { pr: 6 },
    'characters-screen': { pr: 4 },
    'chrome-builder': { pr: 6 },
    'chrome-camp-plan': { pr: 3 },
    'chrome-chase': { pr: 3, stopgap: ['.wastes-exploration .chase-screen .actions'] },
    'chrome-crawl': { pr: 3, stopgap: ['.wastes-exploration .exploration-party'] },
    'chrome-crew': { pr: 3, stopgap: ['.hud-crew'] },
    'chrome-ending': { pr: 3, stopgap: ['.builder.chrome-list'] },
    'chrome-fight': { pr: 2, stopgap: ['.battle-screen', '.battle-orders', '.turn-row .acting'] },
    'chrome-level-up': { pr: 3 },
    'chrome-map': { pr: 3, stopgap: ['.wastes-exploration .exploration-party'] },
    'chrome-map-popups': { pr: 3 },
    'chrome-network': { pr: 2 },
    'chrome-new-campaign': { pr: 6 },
    'chrome-operator-sheet': { pr: 3 },
    'chrome-operators': { pr: 6, stopgap: ['.builder.chrome-list'] },
    'chrome-road-fight': {
      pr: 2,
      stopgap: ['.battle-screen', '.battle-orders', '.turn-row .acting'],
    },
    'chrome-save-slots': { pr: 6 },
    'chrome-skirmish-setup': { pr: 6, stopgap: ['.builder.chrome-list'] },
    'chrome-town': { pr: 3, stopgap: ['.hud-crew'] },
    'chrome-windows': { pr: 3 },
    dungeon: { pr: 4 },
    'fantasy-popups': { pr: 4 },
    'fight-overland': { pr: 5 },
    formation: { pr: 4 },
    'hint-sheet': { pr: 4 },
    inventory: { pr: 4 },
    'keys-sheet': { pr: 4 },
    'level-editor': { pr: 6 },
    'level-up-fantasy': { pr: 4 },
    'map-editor': { pr: 6 },
    'overland-map': { pr: 4 },
    'rescue-panel': { pr: 5 },
    'sheet-popup': { pr: 4 },
    'tabula-rasa': { pr: 4 },
    toasts: { pr: 4 },
    town: { pr: 4 },
    'windows-fantasy': { pr: 4 },
    'world-start': { pr: 6 },
  };
