import { describe, expect, it } from 'vitest';
import {
  buildFiscalQrPayload,
  hasValidSiTaxIdCheckDigit,
  validateTaxId,
} from '../src/lib/fiscal';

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

  it('preveri kontrolno števko SI davčne številke po modulu 11 (uteži 8..2)', () => {
    // 1501255 -> 8+35+0+5+8+15+10 = 81; 81 % 11 = 4; 11 - 4 = 7
    expect(hasValidSiTaxIdCheckDigit('15012557')).toBe(true);
    expect(hasValidSiTaxIdCheckDigit('SI15012557')).toBe(true);
    // 4829103 -> 32+56+12+45+4+0+6 = 155; 155 % 11 = 1 -> check digit 0
    expect(hasValidSiTaxIdCheckDigit('48291030')).toBe(true);
    expect(hasValidSiTaxIdCheckDigit('SI48291037')).toBe(false);
    // 1000010 -> 1*8 + 1*3 = 11; 11 % 11 = 0 -> never valid
    expect(hasValidSiTaxIdCheckDigit('10000100')).toBe(false);
  });

  it('sestavi veljavno QR vsebino brez NaN tudi pri neveljavnem datumu', () => {
    const siQr = buildFiscalQrPayload({
      country: 'SI',
      zoi: 'abcdef0123456789abcdef0123456789',
      eor: '',
      taxId: 'SI15012557',
      issuedAtIso: 'not-a-date',
      totalDueCents: 1200,
    });
    expect(siQr).toMatch(/^\d{60}$/);

    const hrQr = buildFiscalQrPayload({
      country: 'HR',
      zoi: 'abc',
      eor: '12345',
      taxId: '12345678901',
      issuedAtIso: 'not-a-date',
      totalDueCents: 1200,
    });
    expect(hrQr).not.toContain('NaN');
    expect(hrQr).toMatch(/datv=\d{8}_\d{4}/);
  });
});