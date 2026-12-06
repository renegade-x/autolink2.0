import { formatPKR, PAYMENT_METHODS, PAYMENT_STATUSES } from '@autolink/shared';

/**
 * One plain sentence about the money for a booking's payment (PRD 5.9).
 * @param {{ method: string, status: string, amount: number, cardLast4: string | null }} payment
 */
export function paymentSentence({ method, status, amount, cardLast4 }) {
  const total = formatPKR(amount);
  if (method === PAYMENT_METHODS.CASH) {
    if (status === PAYMENT_STATUSES.PAID) return `${total} paid in cash.`;
    if (status === PAYMENT_STATUSES.VOID) return 'Nothing to pay: the trip did not go ahead.';
    return `Pay ${total} in cash when you pick up the car.`;
  }
  const card = `your card ending ${cardLast4}`;
  switch (status) {
    case PAYMENT_STATUSES.PAID:
      return `${total} charged to ${card}.`;
    case PAYMENT_STATUSES.AUTHORISED:
      return `${total} is held on ${card} and charged only if the dealership accepts.`;
    case PAYMENT_STATUSES.REFUNDED:
      return `${total} refunded to ${card}.`;
    default:
      return `No charge to ${card}.`;
  }
}
