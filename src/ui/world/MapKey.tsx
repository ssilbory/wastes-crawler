import { keyText, type KeyEntry } from '../../render/map-key.ts';

/** The key to what a level map draws, naming only the kinds drawn (map-key.ts). */
export function MapKey<K extends string>(props: {
  kinds: readonly K[];
  table: Record<K, KeyEntry>;
}) {
  if (!props.kinds.length) return null;
  return <p class="map-key crawl-map-key">{keyText(props.kinds, props.table)}</p>;
}
