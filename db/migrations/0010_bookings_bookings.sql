-- Up Migration
-- Each booking snapshots every price input (PRD 5.7); totals are checked here too,
-- so a bad write can never store an inconsistent price.
CREATE TABLE bookings (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference          text NOT NULL,
  vehicle_id         uuid NOT NULL,
  customer_id        uuid NOT NULL REFERENCES users (id),
  dealership_id      uuid NOT NULL REFERENCES dealerships (id),
  start_date         date NOT NULL,
  end_date           date NOT NULL,
  days               smallint NOT NULL,
  with_driver        boolean NOT NULL DEFAULT false,
  status             booking_status NOT NULL,
  payment_method     payment_method NOT NULL,

  daily_rate         integer NOT NULL,
  driver_fee_per_day integer NOT NULL DEFAULT 0,
  discount_pct       smallint NOT NULL DEFAULT 0,
  car_subtotal       integer NOT NULL,
  discount_amount    integer NOT NULL DEFAULT 0,
  driver_total       integer NOT NULL DEFAULT 0,
  total              integer NOT NULL,
  deposit_amount     integer NOT NULL,
  km_per_day         integer NOT NULL,
  extra_km_fee       integer NOT NULL,

  start_odometer     integer,
  end_odometer       integer,
  extra_km_charge    integer,
  decline_reason     text,
  cancel_reason      text,
  cancelled_by       text,
  idempotency_key    uuid NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  -- When the dealer accepted or declined (response-time stats).
  responded_at       timestamptz,

  CONSTRAINT bookings_reference_key UNIQUE (reference),
  CONSTRAINT bookings_reference_format CHECK (reference ~ '^AL-[A-Z0-9]{6}$'),
  CONSTRAINT bookings_customer_idempotency_key UNIQUE (customer_id, idempotency_key),
  CONSTRAINT bookings_vehicle_dealership_fkey FOREIGN KEY (vehicle_id, dealership_id)
    REFERENCES vehicles (id, dealership_id),

  CONSTRAINT bookings_dates_order CHECK (end_date >= start_date),
  CONSTRAINT bookings_days_match CHECK (days = end_date - start_date + 1 AND days BETWEEN 1 AND 30),

  CONSTRAINT bookings_price_inputs_valid CHECK (
    daily_rate > 0 AND driver_fee_per_day >= 0 AND discount_pct BETWEEN 0 AND 50
    AND deposit_amount >= 0 AND km_per_day > 0 AND extra_km_fee >= 0
  ),
  CONSTRAINT bookings_price_math CHECK (
    car_subtotal = daily_rate * days
    AND discount_amount BETWEEN 0 AND car_subtotal
    AND driver_total = driver_fee_per_day * days
    AND total = car_subtotal - discount_amount + driver_total
  ),
  CONSTRAINT bookings_driver_total_only_with_driver CHECK (with_driver OR driver_total = 0),

  CONSTRAINT bookings_odometer_range CHECK (
    start_odometer BETWEEN 0 AND 2000000 AND end_odometer BETWEEN 0 AND 2000000
  ),
  CONSTRAINT bookings_odometer_order CHECK (end_odometer >= start_odometer),
  CONSTRAINT bookings_extra_km_charge_positive CHECK (extra_km_charge >= 0),
  CONSTRAINT bookings_decline_reason_length CHECK (char_length(decline_reason) BETWEEN 5 AND 200),
  CONSTRAINT bookings_cancel_reason_length CHECK (char_length(cancel_reason) BETWEEN 5 AND 200),
  CONSTRAINT bookings_cancelled_by_actor CHECK (cancelled_by IN ('customer', 'dealer', 'system')),
  CONSTRAINT bookings_cancelled_by_matches_status CHECK (
    (status = 'cancelled') = (cancelled_by IS NOT NULL)
  ),
  CONSTRAINT bookings_decline_reason_when_declined CHECK (
    status <> 'declined' OR decline_reason IS NOT NULL
  ),
  CONSTRAINT bookings_completed_has_odometers CHECK (
    status <> 'completed'
    OR (start_odometer IS NOT NULL AND end_odometer IS NOT NULL AND extra_km_charge IS NOT NULL)
  ),
  CONSTRAINT bookings_active_has_start_odometer CHECK (
    status <> 'active' OR start_odometer IS NOT NULL
  ),

  -- The double-booking guarantee (PRD 5.8): inclusive ranges, so same-day
  -- handover is also rejected. Only statuses that hold the car take part.
  CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
    vehicle_id WITH =,
    daterange(start_date, end_date, '[]') WITH &&
  ) WHERE (status IN ('pending', 'confirmed', 'active'))
);

CREATE INDEX bookings_customer_status_idx ON bookings (customer_id, status);
CREATE INDEX bookings_dealership_status_start_idx ON bookings (dealership_id, status, start_date);
-- Expiry job: pending requests by age.
CREATE INDEX bookings_pending_created_idx ON bookings (created_at) WHERE status = 'pending';

CREATE TRIGGER bookings_set_updated_at
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE IF EXISTS bookings;
