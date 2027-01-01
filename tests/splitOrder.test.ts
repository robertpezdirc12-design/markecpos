import { describe, expect, it } from 'vitest';
import { splitOrderLines } from '../src/lib/splitOrderLines';
import { makeLine, makeOrder } from './fixtures';

describe('splitOrderLines – delitev naročila po postavkah', () => {
  it('delitev pice: 2 kose po 9,90 € (z popustom) ostanejo po 9,90 €', () => {
    // 2 × 19,80 € = 39,60 €; skupni popust 19,80 € → 9,90 € na kos.
    const source = makeOrder({
      lines: [
        makeLine({
          menuItemId: 'item-1',
          nameSnapshot: 'Pizza Margarita',
          quantity: 2,
          unitPriceCentsSnapshot: 1980,
          lineTotalCents: 3960,
          lineDiscountType: 'item',
          lineDiscountKind: 'percent',
          lineDiscountValue: 50,
          lineDiscountCents: 1980,
        }),
      ],
    });

    const { remainingLines, movedLines } = splitOrderLines(source, { [source.lines[0].id]: 1 });

    expect(movedLines).toHaveLength(1);
    expect(remainingLines).toHaveLength(1);

    expect(movedLines[0].quantity).toBe(1);
    expect(movedLines[0].lineTotalCents).toBe(1980);
    expect(movedLines[0].lineDiscountCents).toBe(990);
    expect(movedLines[0].lineTotalCents - movedLines[0].lineDiscountCents).toBe(990);

    expect(remainingLines[0].quantity).toBe(1);
    expect(remainingLines[0].lineTotalCents).toBe(1980);
    expect(remainingLines[0].lineDiscountCents).toBe(990);
  });

  it('celotna postavka se premakne skupaj', () => {
    const source = makeOrder({
      lines: [
        makeLine({
          quantity: 2,
          unitPriceCentsSnapshot: 1980,
          lineTotalCents: 3960,
          lineDiscountCents: 1980,
        }),
      ],
    });

    const { remainingLines, movedLines } = splitOrderLines(source, { [source.lines[0].id]: 2 });

    expect(remainingLines).toHaveLength(0);
    expect(movedLines).toHaveLength(1);
    expect(movedLines[0].quantity).toBe(2);
    expect(movedLines[0].lineTotalCents).toBe(3960);
    expect(movedLines[0].lineDiscountCents).toBe(1980);
  });

  it('izpraznjene postavke ne premakne', () => {
    const source = makeOrder({
      lines: [
        makeLine({
          id: 'voided',
          quantity: 2,
          unitPriceCentsSnapshot: 1980,
          lineTotalCents: 3960,
          voided: true,
        }),
      ],
    });

    const { remainingLines, movedLines } = splitOrderLines(source, { voided: 2 });

    expect(remainingLines).toHaveLength(1);
    expect(movedLines).toHaveLength(0);
    expect(remainingLines[0].voided).toBe(true);
  });

  it('zaokroži decimalno količino in znesek na cele cente pri delitvi', () => {
    const source = makeOrder({
      lines: [
        makeLine({
          id: 'dec-1',
          quantity: 1.5,
          unitPriceCentsSnapshot: 1000,
          lineTotalCents: 1500,
          lineDiscountCents: 0,
        }),
      ],
    });

    const { remainingLines, movedLines } = splitOrderLines(source, { 'dec-1': 0.3 });

    expect(remainingLines).toHaveLength(1);
    expect(movedLines).toHaveLength(1);
    expect(remainingLines[0].quantity).toBe(1.2);
    expect(remainingLines[0].lineTotalCents).toBe(1200);
    expect(movedLines[0].quantity).toBe(0.3);
    expect(movedLines[0].lineTotalCents).toBe(300);
  });
});