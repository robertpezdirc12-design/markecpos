import { describe, expect, it } from 'vitest';
import { matchesOperatorScope } from '../src/lib/operatorScope';

describe('operator scope filter', () => {
  it('filters to the active operator without changing order data', () => {
    const mine = { id: 'o1', operatorId: 'op-1', operatorName: 'Maja' };
    const other = { id: 'o2', operatorId: 'op-2', operatorName: 'Ana' };

    expect(matchesOperatorScope(mine, 'op-1', 'mine')).toBe(true);
    expect(matchesOperatorScope(other, 'op-1', 'mine')).toBe(false);
    expect(matchesOperatorScope(other, 'op-1', 'all')).toBe(true);

    expect(mine.operatorId).toBe('op-1');
    expect(other.operatorId).toBe('op-2');
  });
});