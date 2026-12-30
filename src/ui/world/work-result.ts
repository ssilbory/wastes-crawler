/** Looking over a lock can reveal a trap just before the check. Ignore
 * that notice and any later turn events, but include a trap springing. */
export function workResult(log: readonly string[], start: number, action: 'check' | 'step') {
  const lines = log.slice(start).map((line) => line.replace(/^[^:]+: /, ''));
  const sprung = lines.find((line) => line.startsWith('The ') && line.endsWith(' springs!'));
  if (action === 'step') return sprung;
  const check = lines.find((line) => !line.includes(' spots a ') && !line.endsWith(' stir.'));
  return [check, sprung].filter(Boolean).join(' ');
}
