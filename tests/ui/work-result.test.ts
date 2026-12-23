import { expect, it } from 'vitest';
import { workResult } from '../../src/ui/world/work-result.ts';

it('keeps the lock check when the party first notices the trap, then springs it', () => {
  const log = [
    'Day 1, Night: The door is locked.',
    'Day 1, Night: Snag spots a spring blade on the door.',
    'Day 1, Night: Grukk breaks the door open.',
    'Day 1, Night: The spring blade springs!',
    'Day 1, Night: The noise carries through the halls.',
  ];
  expect(workResult(log, 1, 'check')).toBe('Grukk breaks the door open. The spring blade springs!');
});

it('only shows a spring from the current step', () => {
  const log = ['Day 1, Night: The dart volley springs!', 'Day 1, Night: Snag avoids it.'];
  expect(workResult(log, 0, 'step')).toBe('The dart volley springs!');
  expect(workResult(log, 1, 'step')).toBeUndefined();
});
