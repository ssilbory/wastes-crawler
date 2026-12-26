import { useLayoutEffect, useRef, useState } from 'preact/hooks';

/** An element's size in whole pixels, and how much larger than usual the text is. */
export function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0, text: 1 });
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current;
      if (!el) return;
      const text = parseFloat(getComputedStyle(document.documentElement).fontSize) / 15;
      const now = { w: el.clientWidth, h: el.clientHeight, text };
      setBox((old) => (JSON.stringify(old) === JSON.stringify(now) ? old : now));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, box };
}
