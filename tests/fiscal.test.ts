import { describe, expect, it } from 'vitest';
import { validateTaxId } from '../src/lib/fiscal';

describe('validateTaxId – B2B / ID za DDV', () => {
  it('zavrne prazno davčno številko', () => {
    expect(validateTaxId('SI', '   ')).toEqual(
      expect.objectContaining({ valid: false })
    );
  });

  it('zavrne napačno vrednost "DDV TEST"', () => {
    expect(validateTaxId('SI', 'DDV TEST').valid).toBe(false);
  });

  it('sprejme veljaven SI ID za DDV (8 števk, obvezno neobvezna predpona SI)', () => {
    expect(validateTaxId('SI', 'SI48291037')).toEqual(
      expect.objectContaining({ valid: true, normalized: 'SI48291037' })
    );
    expect(validateTaxId('SI', '48291037').valid).toBe(true);
  });

  it('zavrne SI ID z naročeno števico števk', () => {
    expect(validateTaxId('SI', '4829103').valid).toBe(false);
    expect(validateTaxId('SI', '482910377').valid).toBe(false);
  });

  it('zahteva 8 števk tudi z namembno predponou', () => {
    expect(validateTaxId('SI', 'SI4829103').valid).toBe(false);
  });
});