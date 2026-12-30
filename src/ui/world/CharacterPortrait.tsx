import { useMemo } from 'preact/hooks';
import type { Character } from '../../data/schemas/index.ts';
import type { Member } from '../../game/world/types.ts';
import {
  BUST,
  characterLook,
  characterPixels,
  type Condition,
} from '../../render/pixel/character/portrait.ts';
import { data } from '../builder/data.ts';
import { imageURL } from './pixel-raster.ts';

export const conditionOf = ({ character: c, frail, dead }: Member): Condition => ({
  hp: c.hp.current,
  maxHp: c.hp.max,
  frail,
  dead,
});

/** A character's face (docs/presentation-plan.md, F7a). What it shows is also in the text by it. */
export function CharacterPortrait(props: { character: Character; now: Condition }) {
  const look = characterLook(data, props.character, props.now);
  // An image: a canvas takes its own layer, and Chromium then draws the text after it less crisply.
  const src = useMemo(() => imageURL(characterPixels(look), BUST, BUST), [JSON.stringify(look)]);
  return (
    <img
      class="character-portrait"
      src={src}
      width={BUST}
      height={BUST}
      alt=""
      aria-hidden="true"
      decoding="sync"
    />
  );
}
