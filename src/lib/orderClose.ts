import type { Order } from '../types';
import { pluralArticles } from './plural';

export type CloseOrderGuard =
  | { ok: true }
  | { ok: false; message: string };

/**
 * Plačilo/Zaključek je dovoljen le za naročila, kjer je miza izpolnjena
 * in so vsi artikli poslani v kuhinjo. Takeaway in dostava (tip 'takeaway')
 * so razen tega pravila odmrnuti.
 */
export function canCloseOrder(order: Order): CloseOrderGuard {
  if (order.type === 'takeaway') return { ok: true };

  if (order.type === 'dine_in' && order.tableNumber === null && order.paymentStatus !== 'paid') {
    return {
      ok: false,
      message:
        'Plačilo zavrnjeno: za dine-in naročilo je potrebna miza. Izberite mizo ali naročilo pretvorite v takeaway/dostavo.',
    };
  }

  const unsent = order.lines.filter((line) => !line.sent);
  if (unsent.length > 0) {
    return {
      ok: false,
      message: `Plačilo zavrnjeno: ${unsent.length} ${pluralArticles(unsent.length)} še ni poslano v kuhinjo. Najprej pošljite vse artikle.`,
    };
  }

  return { ok: true };
}