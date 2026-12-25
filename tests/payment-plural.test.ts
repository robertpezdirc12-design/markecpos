import { describe, expect, it } from 'vitest';
import { cashShortfallMessage } from '../src/lib/paymentMessages';
import {
  pluralArticles,
  pluralGuests,
  pluralPeople,
  pluralTables,
} from '../src/lib/plural';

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
    expect(pluralGuests(3)).toBe('gostje');
    expect(pluralGuests(4)).toBe('gostje');
    expect(pluralGuests(5)).toBe('gostov');
  });

  it('uses correct person and table forms', () => {
    expect(pluralPeople(1)).toBe('oseba');
    expect(pluralPeople(2)).toBe('osebi');
    expect(pluralPeople(3)).toBe('osebe');
    expect(pluralPeople(4)).toBe('osebe');
    expect(pluralPeople(5)).toBe('oseb');

    expect(pluralTables(1)).toBe('miza');
    expect(pluralTables(2)).toBe('mize');
    expect(pluralTables(3)).toBe('mize');
    expect(pluralTables(4)).toBe('mize');
    expect(pluralTables(5)).toBe('miz');
  });

  it('uses correct article forms', () => {
    expect(pluralArticles(1)).toBe('artikel');
    expect(pluralArticles(2)).toBe('artikla');
    expect(pluralArticles(3)).toBe('artikla');
    expect(pluralArticles(4)).toBe('artikla');
    expect(pluralArticles(5)).toBe('artiklov');
  });
});