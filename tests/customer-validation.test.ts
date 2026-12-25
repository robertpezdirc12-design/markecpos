import { describe, expect, it } from 'vitest';
import { validateCustomerDraft } from '../src/lib/customerValidation';

const existing = [
  { id: 'c1', name: 'Maja', phone: '041123456', email: 'maja@example.si' },
];

describe('customer validation', () => {
  it('rejects an invalid phone', () => {
    const result = validateCustomerDraft(
      { name: 'Novak', phone: 'abc', email: 'novak@example.si' },
      existing
    );
    expect(result.ok).toBe(false);
    expect(result.error).toContain('telefonsko');
  });

  it('rejects a duplicate email', () => {
    const result = validateCustomerDraft(
      { name: 'Drugi', phone: '040999888', email: 'MAJA@example.si' },
      existing
    );
    expect(result.ok).toBe(false);
    expect(result.error).toContain('e-pošta');
  });

  it('rejects a duplicate phone', () => {
    const result = validateCustomerDraft(
      { name: 'Drugi', phone: '041 123 456', email: 'drug@example.si' },
      existing
    );
    expect(result.ok).toBe(false);
    expect(result.error).toContain('telefonska');
  });

  it('allows editing the same customer', () => {
    const result = validateCustomerDraft(
      { name: 'Maja Novak', phone: '041123456', email: 'maja@example.si', editingId: 'c1' },
      existing
    );
    expect(result.ok).toBe(true);
  });
});