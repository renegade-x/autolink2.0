import { cardSchema, ERROR_CODES, formatPKR, PAYMENT_METHODS } from '@autolink/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, FormAlert, Input, SegmentedControl } from '../../components/ui/index.js';
import { isApiError } from '../../lib/api.js';
import { applyServerErrors } from '../../lib/formErrors.js';

const METHOD_OPTIONS = [
  { value: PAYMENT_METHODS.CARD, label: 'Card' },
  { value: PAYMENT_METHODS.CASH, label: 'Cash at pickup' },
];
const CARD_FIELDS = ['card.number', 'card.expiry', 'card.cvc', 'card.nameOnCard'];
const cardFormSchema = z.object({ card: cardSchema });
const EMPTY_CARD = { number: '', expiry: '', cvc: '', nameOnCard: '' };

/** What happens to the money, in one line per method and booking type (PRD 5.9). */
function paymentNote(method, instantBook, total) {
  if (method === PAYMENT_METHODS.CASH) {
    return `Pay ${formatPKR(total)} in cash when you pick up the car.`;
  }
  return instantBook
    ? `${formatPKR(total)} is charged now.`
    : `${formatPKR(total)} is held on your card and charged only if the dealership accepts.`;
}

/** @param {{ register: Function, errors: Record<string, any> }} props */
function CardFields({ register, errors }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Input
        label="Card number"
        inputMode="numeric"
        autoComplete="cc-number"
        className="sm:col-span-2"
        error={errors.card?.number?.message}
        data-testid="pay-card-number"
        {...register('card.number')}
      />
      <Input
        label="Expiry"
        placeholder="MM/YY"
        inputMode="numeric"
        autoComplete="cc-exp"
        error={errors.card?.expiry?.message}
        data-testid="pay-card-expiry"
        {...register('card.expiry')}
      />
      <Input
        label="Security code"
        inputMode="numeric"
        autoComplete="cc-csc"
        error={errors.card?.cvc?.message}
        data-testid="pay-card-cvc"
        {...register('card.cvc')}
      />
      <Input
        label="Name on card"
        autoComplete="cc-name"
        className="sm:col-span-2"
        error={errors.card?.nameOnCard?.message}
        data-testid="pay-card-name"
        {...register('card.nameOnCard')}
      />
    </div>
  );
}

/**
 * Card or cash (simulated, PRD 5.9). Card details are checked with the shared
 * schema here and again by the API; only the last 4 digits are stored.
 * @param {{ total: number, instantBook: boolean, pending: boolean,
 *   onSubmit: (payment: { paymentMethod: string, card?: Record<string, string> },
 *     handlers: { onError: (error: unknown) => void }) => void,
 *   onBack: () => void, changeDatesTo: string }} props
 *   changeDatesTo: the car page with this trip, offered when the dates were just taken
 */
export function PaymentForm({ total, instantBook, pending, onSubmit, onBack, changeDatesTo }) {
  const [method, setMethod] = useState(PAYMENT_METHODS.CARD);
  const [formError, setFormError] = useState(null);
  const [datesTaken, setDatesTaken] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(cardFormSchema), defaultValues: { card: EMPTY_CARD } });

  const onError = (error) => {
    // A 409 (dates taken, car paused) is shown as the API wrote it (CLAUDE.md 6).
    setDatesTaken(isApiError(error) && error.code === ERROR_CODES.BOOKING_OVERLAP);
    setFormError(applyServerErrors(error, setError, CARD_FIELDS));
  };
  const submit = (payment) => {
    setFormError(null);
    setDatesTaken(false);
    onSubmit(payment, { onError });
  };
  const onFormSubmit = (event) => {
    if (method === PAYMENT_METHODS.CARD) {
      return handleSubmit(({ card }) => submit({ paymentMethod: method, card }))(event);
    }
    event.preventDefault();
    submit({ paymentMethod: method });
  };

  return (
    <form noValidate onSubmit={onFormSubmit} className="flex flex-col gap-6" data-testid="pay-form">
      <h2 className="text-h2-sm font-bold">Payment</h2>
      <FormAlert message={formError} testId="pay-error" />
      {datesTaken && (
        <Button
          to={changeDatesTo}
          variant="secondary"
          className="self-start"
          data-testid="pay-change-dates"
        >
          Choose other dates
        </Button>
      )}
      <SegmentedControl
        label="Pay by"
        name="pay-method"
        options={METHOD_OPTIONS}
        value={method}
        onChange={setMethod}
      />
      {method === PAYMENT_METHODS.CARD && (
        <>
          <p className="text-sm text-fg-muted" data-testid="pay-demo-note">
            This is a demo: no money moves. Try the test card 4242 4242 4242 4242.
          </p>
          <CardFields register={register} errors={errors} />
        </>
      )}
      <p className="text-sm" data-testid="pay-note">
        {paymentNote(method, instantBook, total)}
      </p>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button variant="secondary" onClick={onBack} data-testid="pay-back">
          Back to trip
        </Button>
        <Button type="submit" loading={pending} data-testid="pay-submit">
          {instantBook ? 'Confirm booking' : 'Send request'}
        </Button>
      </div>
    </form>
  );
}
