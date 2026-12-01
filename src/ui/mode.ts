// Which game the title screen and the menu are set to: the fantasy crawler (Worlds Without
// Number) or Chrome Wastes (Cities Without Number). Kept in browser storage; storage can be
// missing or blocked, so the fantasy game stands in and a change lasts for the session.
import { useEffect, useState } from 'preact/hooks';

export type Mode = 'fantasy' | 'chrome';

const KEY = 'wastes-crawler.mode';

function load(): Mode {
  try {
    return localStorage.getItem(KEY) === 'chrome' ? 'chrome' : 'fantasy';
  } catch {
    return 'fantasy';
  }
}

let current = load();
const listeners = new Set<(m: Mode) => void>();

export const getMode = (): Mode => current;

export function setMode(m: Mode): void {
  if (m === current) return;
  current = m;
  try {
    localStorage.setItem(KEY, m);
  } catch {
    // Kept for this session only.
  }
  for (const listen of listeners) listen(m);
}

export function useMode(): Mode {
  const [m, set] = useState(current);
  useEffect(() => {
    listeners.add(set);
    return () => void listeners.delete(set);
  }, []);
  return m;
}
