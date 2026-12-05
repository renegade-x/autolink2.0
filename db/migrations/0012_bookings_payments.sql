-- Up Migration
-- Simulated payments: one per booking. Only the last 4 card digits are ever stored.
CREATE TABLE payments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  method     payment_method NOT NULL,
  amount     integer NOT NULL,
  status     payment_status NOT NULL,
  card_last4 text,
  reference  text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT payments_booking_id_key UNIQUE (booking_id),
  CONSTRAINT payments_reference_key UNIQUE (reference),
  CONSTRAINT payments_amount_positive CHECK (amount >= 0),
  CONSTRAINT payments_card_last4_format CHECK (card_last4 ~ '^[0-9]{4}$'),
  CONSTRAINT payments_card_last4_only_for_card CHECK ((method = 'card') = (card_last4 IS NOT NULL)),
  CONSTRAINT payments_status_fits_method CHECK (
    (method = 'card' AND status IN ('authorised', 'paid', 'refunded', 'void'))
    OR (method = 'cash' AND status IN ('due_at_pickup', 'paid', 'void'))
  )
);

CREATE TRIGGER payments_set_updated_at
  BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE IF EXISTS payments;
