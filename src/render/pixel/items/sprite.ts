/** Rows of ink keys, all as long as each other; a dot is empty. `dye` colors p-s from dark to light. */
export type Sprite = readonly string[] | { dye: readonly number[]; rows: readonly string[] };
export type Sprites = Record<string, Sprite>;
