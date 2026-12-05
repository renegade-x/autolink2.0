-- Up Migration
-- Drafts may be incomplete (the five-step form saves between steps); every other
-- status requires the full listing. Money is integer PKR.
CREATE TABLE vehicles (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id        uuid NOT NULL REFERENCES dealerships (id),
  make                 text,
  model                text,
  variant              text,
  year                 smallint,
  category             vehicle_category,
  transmission         transmission,
  fuel                 fuel_type,
  seats                smallint,
  bags                 smallint,
  description          text,
  city                 text,
  pickup_area          text,
  price_per_day        integer,
  driver_option        driver_option,
  driver_fee_per_day   integer,
  weekly_discount_pct  smallint NOT NULL DEFAULT 0,
  monthly_discount_pct smallint NOT NULL DEFAULT 0,
  deposit_amount       integer,
  km_per_day           integer,
  extra_km_fee         integer,
  instant_book         boolean NOT NULL DEFAULT false,
  status               vehicle_status NOT NULL DEFAULT 'draft',
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),

  -- Lets bookings reference (vehicle, dealership) together so they cannot disagree.
  CONSTRAINT vehicles_id_dealership_key UNIQUE (id, dealership_id),

  CONSTRAINT vehicles_make_length CHECK (char_length(make) BETWEEN 2 AND 40),
  CONSTRAINT vehicles_model_length CHECK (char_length(model) BETWEEN 1 AND 40),
  CONSTRAINT vehicles_variant_length CHECK (char_length(variant) <= 40),
  -- Upper bound (current year + 1) moves with time, so the app enforces it.
  CONSTRAINT vehicles_year_range CHECK (year BETWEEN 1990 AND 2100),
  CONSTRAINT vehicles_seats_range CHECK (seats BETWEEN 2 AND 9),
  CONSTRAINT vehicles_bags_range CHECK (bags BETWEEN 0 AND 8),
  CONSTRAINT vehicles_description_length CHECK (char_length(description) <= 1000),
  CONSTRAINT vehicles_city_supported CHECK (
    city IN ('Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar')
  ),
  CONSTRAINT vehicles_pickup_area_length CHECK (char_length(pickup_area) BETWEEN 2 AND 60),
  CONSTRAINT vehicles_price_per_day_range CHECK (price_per_day BETWEEN 1000 AND 500000),
  CONSTRAINT vehicles_driver_fee_range CHECK (driver_fee_per_day BETWEEN 0 AND 50000),
  CONSTRAINT vehicles_weekly_discount_range CHECK (weekly_discount_pct BETWEEN 0 AND 50),
  CONSTRAINT vehicles_monthly_discount_range CHECK (monthly_discount_pct BETWEEN 0 AND 50),
  CONSTRAINT vehicles_deposit_range CHECK (deposit_amount BETWEEN 0 AND 1000000),
  CONSTRAINT vehicles_km_per_day_range CHECK (km_per_day BETWEEN 50 AND 1000),
  CONSTRAINT vehicles_extra_km_fee_range CHECK (extra_km_fee BETWEEN 0 AND 1000),

  CONSTRAINT vehicles_driver_fee_required CHECK (
    driver_option IS NULL OR driver_option = 'self' OR driver_fee_per_day IS NOT NULL
  ),
  CONSTRAINT vehicles_complete_unless_draft CHECK (
    status = 'draft' OR (
      make IS NOT NULL AND model IS NOT NULL AND year IS NOT NULL
      AND category IS NOT NULL AND transmission IS NOT NULL AND fuel IS NOT NULL
      AND seats IS NOT NULL AND bags IS NOT NULL
      AND city IS NOT NULL AND pickup_area IS NOT NULL
      AND price_per_day IS NOT NULL AND driver_option IS NOT NULL
      AND deposit_amount IS NOT NULL AND km_per_day IS NOT NULL AND extra_km_fee IS NOT NULL
    )
  )
);

-- Search: active cars by city and category, sorted or filtered by price.
CREATE INDEX vehicles_search_idx ON vehicles (status, city, category, price_per_day);
CREATE INDEX vehicles_dealership_id_idx ON vehicles (dealership_id);

CREATE TRIGGER vehicles_set_updated_at
  BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE IF EXISTS vehicles;
