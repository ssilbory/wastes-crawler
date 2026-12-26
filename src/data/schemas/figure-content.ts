import { z } from 'zod';

/**
 * How a combatant is drawn on the fight screen (docs/presentation-plan.md, V3): presentation only,
 * never read by the rules. Each name is an SVG figure in src/ui/arena/Figures.tsx.
 */
export const MonsterFigureSchema = z.enum([
  'commoner',
  'soldier',
  'brute',
  'clawed-beastman',
  'caster',
  'giant',
  'walking-dead',
  'automaton',
  'beast',
  'great-beast',
  'grazer',
  'pack-bison',
  'vermin',
  'big-cat',
  'boar',
  'tusker',
  'unicorn',
  'shelled',
  'lizard',
  'crawler',
  'serpent',
  'winged',
  'wyrm',
  'swarm',
  'ooze',
  'fungus',
  'tree',
  'spirit',
]);
export type MonsterFigure = z.infer<typeof MonsterFigureSchema>;

/** A people's build and the mark on its head; armor, weapon, and shield come from the sheet. */
export const PeopleLookSchema = z.strictObject({
  body: z.enum(['standard', 'small', 'centaur']),
  head: z.enum(['plain', 'ears', 'horns', 'tusks', 'beard']),
});
export type PeopleLook = z.infer<typeof PeopleLookSchema>;

/** The head a portrait draws (src/render/pixel/character/faces.ts): one to a people or a lineage. */
export const FaceSchema = z.enum([
  'goblin',
  'orc',
  'elf',
  'gnome',
  'deer',
  'goat',
  'lion',
  'bison',
  'herd',
  'pack',
  'predator',
]);
export type Face = z.infer<typeof FaceSchema>;

/** How worn armor or clothes look at a portrait's collar and shoulders. */
export const GarbSchema = z.enum([
  'tunic',
  'fine',
  'noble',
  'leather',
  'linen',
  'robe',
  'pieced',
  'mail',
  'hauberk',
  'breastplate',
  'scales',
  'plate',
]);
export type Garb = z.infer<typeof GarbSchema>;

/** The shape of a weapon in hand. */
export const HeldSchema = z.enum([
  'blade',
  'great',
  'dagger',
  'axe',
  'mace',
  'maul',
  'spear',
  'polearm',
  'staff',
  'bow',
  'gun',
  'fist',
]);
export type Held = z.infer<typeof HeldSchema>;

/**
 * An item's picture (src/render/pixel/items/): a weapon's shape, armor's or clothes' look, or one of
 * the kinds that content names for the rest of the gear.
 */
export const ItemIconSchema = z.enum([
  ...HeldSchema.options,
  ...GarbSchema.options,
  'crossbow',
  'arrows',
  'bolts',
  'buckler',
  'shield',
  'tower-shield',
  'barding',
  'pack',
  'sack',
  'boots',
  'candle',
  'torch',
  'lantern',
  'oil',
  'tinder',
  'waterskin',
  'flask',
  'rations',
  'firewood',
  'antidote',
  'pouch',
  'rope',
  'hook',
  'crowbar',
  'hammer',
  'tools',
  'shovel',
  'spikes',
  'pot',
  'mirror',
  'paper',
  'quill',
  'alembic',
  'lockpicks',
  'lute',
  'cart',
  'potion',
  'scroll',
  'wand',
  'spellstaff',
  'rod',
  'hide',
  'timber',
  'ingot',
  'gem',
  'essence',
  'die',
  'coins',
]);
export type ItemIcon = z.infer<typeof ItemIconSchema>;
