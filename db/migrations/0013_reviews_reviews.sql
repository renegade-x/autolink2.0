-- Up Migration
-- One review per completed booking; overall score plus four aspects (PRD 5.12).
CREATE TABLE reviews (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id    uuid NOT NULL REFERENCES bookings (id),
  vehicle_id    uuid NOT NULL REFERENCES vehicles (id),
  dealership_id uuid NOT NULL REFERENCES dealerships (id),
  customer_id   uuid NOT NULL REFERENCES users (id),
  rating        smallint NOT NULL,
  cleanliness   smallint NOT NULL,
  condition     smallint NOT NULL,
  communication smallint NOT NULL,
  value         smallint NOT NULL,
  comment       text,
  dealer_reply  text,
  replied_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT reviews_booking_id_key UNIQUE (booking_id),
  CONSTRAINT reviews_scores_range CHECK (
    rating BETWEEN 1 AND 5 AND cleanliness BETWEEN 1 AND 5 AND condition BETWEEN 1 AND 5
    AND communication BETWEEN 1 AND 5 AND value BETWEEN 1 AND 5
  ),
  CONSTRAINT reviews_comment_length CHECK (char_length(comment) <= 500),
  CONSTRAINT reviews_dealer_reply_length CHECK (char_length(dealer_reply) BETWEEN 1 AND 500),
  CONSTRAINT reviews_reply_has_time CHECK ((dealer_reply IS NULL) = (replied_at IS NULL))
);

CREATE INDEX reviews_vehicle_id_idx ON reviews (vehicle_id);
CREATE INDEX reviews_dealership_id_idx ON reviews (dealership_id);

CREATE TRIGGER reviews_set_updated_at
  BEFORE UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE IF EXISTS reviews;
