import { describe, expect, it } from 'vitest';
import { cashShortfallMessage } from '../src/lib/paymentMessages';
import { pluralGuests, pluralPeople } from '../src/lib/plural';

describe('cash shortfall message', () => {
  it('shows the missing amount when cash is too low', () => {
    expect(cashShortfallMessage(100, 650)).toBe(
      'Manjka 5,50 €; potrebujete najmanj 6,50 €.'
    );
  });

  it('asks for an amount when nothing was tendered', () => {
    expect(cashShortfallMessage(0, 650)).toBe('Vnesite znesek gotovine.');
  });

  it('is silent when cash covers the remaining amount', () => {
    expect(cashShortfallMessage(650, 650)).toBe('');
    expect(cashShortfallMessage(700, 650)).toBe('');
  });
});

describe('plural forms', () => {
  it('uses correct guest forms', () => {
    expect(pluralGuests(1)).toBe('gost');
    expect(pluralGuests(2)).toBe('gosta');
    expect(pluralGuests(3)).toBe('gosti');
    expect(pluralGuests(4)).toBe('gosti');
    expect(pluralGuests(5)).toBe('gostov');
  });

  it('uses correct person forms', () => {
    expect(pluralPeople(1)).toBe('oseba');
    expect(pluralPeople(2)).toBe('osebi');
    expect(pluralPeople(3)).toBe('osebe');
    expect(pluralPeople(4)).toBe('osebe');
    expect(pluralPeople(5)).toBe('oseb');
  });
});