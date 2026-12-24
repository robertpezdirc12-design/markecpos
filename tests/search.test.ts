import { describe, expect, it } from 'vitest';
import { foldSearchText, orderMatchesSearch } from '../src/lib/search';
import { makeLine, makeOrder } from './fixtures';

describe('foldSearchText – obvladovanje diakritike', () => {
  it('pretvori Čevapčiči v cevapcici', () => {
    expect(foldSearchText('Čevapčiči')).toBe('cevapcici');
    expect(foldSearchText('ČEVAPČIČI')).toBe('cevapcici');
    expect(foldSearchText('Žluťoučký')).toBe('zlutoucky');
  });
});

describe('orderMatchesSearch – iskanje v naročilih', () => {
  it('najde Čevapčiči iz vnosu cevapcici', () => {
    const order = makeOrder({
      lines: [makeLine({ nameSnapshot: 'Čevapčiči', quantity: 2 })],
    });

    expect(orderMatchesSearch(order, 'cevapcici')).toBe(true);
    expect(orderMatchesSearch(order, 'CEVAPČIČI')).toBe(true);
  });

  it('najde ime postavke tudi, če je iskanje po naročilu po postavkah', () => {
    const order = makeOrder({
      orderNumber: 'RAC-042',
      lines: [
        makeLine({
          nameSnapshot: 'Pizza Prosciutto',
          selectedModifiers: [
            {
              groupId: 'g1',
              groupName: 'Omeža',
              optionId: 'o1',
              optionName: 'Corn',
              priceDeltaCents: 0,
            },
          ],
        }),
      ],
    });

    expect(orderMatchesSearch(order, 'corn')).toBe(true);
    expect(orderMatchesSearch(order, 'prosciutto')).toBe(true);
    expect(orderMatchesSearch(order, 'razlicno')).toBe(false);
  });

  it('podpira več besed hkrati', () => {
    const order = makeOrder({
      lines: [makeLine({ nameSnapshot: 'Čevapčiči', lineNote: 'z kislo' })],
    });

    expect(orderMatchesSearch(order, 'cevapcici kislo')).toBe(true);
    expect(orderMatchesSearch(order, 'cevapcici pizza')).toBe(false);
  });

  it('prazna poizvedba ni filter', () => {
    const order = makeOrder({ lines: [makeLine({ nameSnapshot: 'Pizza' })] });
    expect(orderMatchesSearch(order, '   ')).toBe(true);
  });
});