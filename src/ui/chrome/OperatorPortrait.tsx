import { useLayoutEffect, useRef } from 'preact/hooks';
import { BUST, operatorPixels, type OperatorLook } from '../../render/pixel/operator.ts';
import './operator-portrait.css';

export function OperatorPortrait({ look }: { look: OperatorLook }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    canvas.current
      ?.getContext('2d')
      ?.putImageData(new ImageData(operatorPixels(look), BUST, BUST), 0, 0);
  }, [JSON.stringify(look)]);
  return (
    <canvas class="operator-portrait" width={BUST} height={BUST} ref={canvas} aria-hidden="true" />
  );
}
