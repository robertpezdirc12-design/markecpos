import { describe, expect, it } from 'vitest';
import type { AttendanceRecord, Operator } from '../src/types';
import {
  findOperatorByPin,
  getClockedInOperatorIds,
  sortOperatorsForLogin,
} from '../src/lib/operatorAuth';

const operators: Operator[] = [
  {
    id: 'op-2',
    name: 'Zana',
    role: 'server',
    pin: '1111',
    active: true,
  } as unknown as Operator,
  {
    id: 'op-1',
    name: 'Maja',
    role: 'cashier',
    pin: '1234',
    active: true,
  } as unknown as Operator,
  {
    id: 'op-3',
    name: 'Inactive',
    role: 'server',
    pin: '9999',
    active: false,
  } as unknown as Operator,
];

const attendance: AttendanceRecord[] = [
  {
    id: 'a1',
    operatorId: 'op-2',
    date: '2026-12-24',
    start: '16:00',
    end: '23:00',
    state: 'on_break',
  } as unknown as AttendanceRecord,
  {
    id: 'a2',
    operatorId: 'op-1',
    date: '2026-12-24',
    start: '16:00',
    end: '23:00',
    state: 'completed',
  } as unknown as AttendanceRecord,
];

describe('operator login helpers', () => {
  it('finds an active operator by 4-digit PIN', () => {
    expect(findOperatorByPin(operators, '1234')?.name).toBe('Maja');
    expect(findOperatorByPin(operators, ' 1234 ')?.name).toBe('Maja');
  });

  it('rejects inactive operators, wrong PIN and partial PINs', () => {
    expect(findOperatorByPin(operators, '9999')).toBeNull();
    expect(findOperatorByPin(operators, '123')).toBeNull();
    expect(findOperatorByPin(operators, '12345')).toBeNull();
  });

  it('restricts a PIN lookup to the selected operator', () => {
    expect(findOperatorByPin(operators, '1111', 'op-1')).toBeNull();
    expect(findOperatorByPin(operators, '1111', 'op-2')?.name).toBe('Zana');
  });

  it('lists only currently clocked-in operators for quick login', () => {
    expect([...getClockedInOperatorIds(attendance)]).toEqual(['op-2']);
  });

  it('sorts quick-login operators first, then alphabetically', () => {
    const sorted = sortOperatorsForLogin(operators, getClockedInOperatorIds(attendance));
    expect(sorted.map((op) => op.id)).toEqual(['op-2', 'op-1']);
  });
});