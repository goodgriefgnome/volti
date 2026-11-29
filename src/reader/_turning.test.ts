import { describe, expect, it } from 'vitest';
import { turnFrom } from './_turning';

describe('turnFrom', () => {
  it('turns along the screens, and back is forward undone', () => {
    expect(turnFrom(0, 3, 1)).toEqual({ to: 'screen', screen: 1 });
    expect(turnFrom(1, 3, 1)).toEqual({ to: 'screen', screen: 2 });
    expect(turnFrom(2, 3, -1)).toEqual({ to: 'screen', screen: 1 });
    expect(turnFrom(1, 3, -1)).toEqual({ to: 'screen', screen: 0 });
  });
  it('goes past the end going forward, and before the start going back', () => {
    expect(turnFrom(2, 3, 1)).toEqual({ to: 'past' });
    expect(turnFrom(0, 3, -1)).toEqual({ to: 'past' });
    expect(turnFrom(0, 1, 1)).toEqual({ to: 'past' });
  });
});
