import { describe, expect, it } from 'vitest';
import { validateB2bBuyerName } from '../src/lib/b2b';

describe('validateB2bBuyerName – B2B naziv podjetja', () => {
  it('zavrne prazen naziv', () => {
    expect(validateB2bBuyerName('')).toBe(
      'Za R1 / račun na podjetje vnesite naziv podjetja.'
    );
  });

  it('zavrne samo presledke', () => {
    expect(validateB2bBuyerName('   ')).toBe(
      'Za R1 / račun na podjetje vnesite naziv podjetja.'
    );
  });

  it('sprejme vnesen naziv podjetja', () => {
    expect(validateB2bBuyerName('Doo d.o.o.')).toBeNull();
    expect(validateB2bBuyerName('  Doo d.o.o.  ')).toBeNull();
  });
});