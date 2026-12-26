// What a combatant was built from, so the fight screen can tell people, creatures, and machines
// apart when it draws them.

export interface Look {
  /** The content it comes from: an SRD stat block, or one of the game's own lists. */
  from: 'npc' | 'creature' | 'machine' | 'sentry';
  id: string;
}
