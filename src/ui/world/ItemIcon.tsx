import type { ItemIcon as Icon } from '../../data/schemas/index.ts';
import type { InventoryEntry } from '../../game/character/items.ts';
import { componentIcon, entryIcon, itemIcon, itemMark } from '../../render/item-view.ts';
import { ICON, iconPixels, type ItemMark } from '../../render/pixel/items/item-icon.ts';
import { MARKER, placePixels, type Place } from '../../render/pixel/items/places.ts';
import { data } from '../builder/data.ts';
import { imageURL } from './pixel-raster.ts';

const drawn = new Map<string, string>();

/** Each picture is drawn once, the first time it shows. */
function once(key: string, draw: () => string): string {
  const url = drawn.get(key) ?? draw();
  drawn.set(key, url);
  return url;
}

function Picture(props: { class: string; src: string; size: number }) {
  const { src, size } = props;
  return (
    <img
      class={props.class}
      src={src}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      decoding="sync"
    />
  );
}

/** An item's picture (docs/presentation-plan.md, F7b). Its name and what the marks mean go beside it. */
export function ItemIcon({ icon, mark }: { icon: Icon; mark?: ItemMark | undefined }) {
  const src = once(`${icon} ${mark?.quality} ${mark?.magic}`, () =>
    imageURL(iconPixels(icon, mark), ICON, ICON),
  );
  return <Picture class="item-icon" src={src} size={ICON} />;
}

/** The picture of a line someone carries, or of a kind of item by its id. */
export function GearIcon({ of }: { of: InventoryEntry | string }) {
  return typeof of === 'string' ? (
    <ItemIcon icon={itemIcon(data, of)} />
  ) : (
    <ItemIcon icon={entryIcon(data, of)} mark={itemMark(data, of)} />
  );
}

/** The picture of a component's type. */
export function ComponentIcon({ id }: { id: string }) {
  const type = data.content.components.find((c) => c.id === id)?.type;
  return <ItemIcon icon={type ? componentIcon(type) : 'sack'} />;
}

/** The marker for where something is carried, with the word beside it. */
export function PlaceMark({ place }: { place: Place }) {
  const src = once(place, () => imageURL(placePixels(place), MARKER, MARKER));
  return <Picture class="place-mark" src={src} size={MARKER} />;
}
