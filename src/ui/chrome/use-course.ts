import { useState } from 'preact/hooks';
import type { Hex } from '../../rules/hex.ts';

/** The hex picked on a map, kept while the crew looks at other screens. */
export function useCourse(map: string | undefined, toMap: () => void) {
  const [picked, setPicked] = useState<{ map: string; hex: Hex } | null>(null);
  const pick = (hex: Hex) => {
    if (map !== undefined) setPicked({ map, hex });
  };
  return {
    dest: picked && picked.map === map ? picked.hex : null,
    pick,
    /** Picks a hex from another screen, and shows the map. */
    follow: (hex: Hex) => {
      pick(hex);
      toMap();
    },
  };
}
