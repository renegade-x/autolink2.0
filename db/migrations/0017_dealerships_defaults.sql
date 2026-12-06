-- Up Migration
-- Default terms and rules a dealership applies to its new cars (PRD 5.11; added by
-- user decision 2026-12-06). All optional; the same ranges as the vehicle columns.
ALTER TABLE dealerships
  ADD COLUMN default_driver_option        driver_option,
  ADD COLUMN default_driver_fee_per_day   integer,
  ADD COLUMN default_weekly_discount_pct  smallint,
  ADD COLUMN default_monthly_discount_pct smallint,
  ADD COLUMN default_deposit_amount       integer,
  ADD COLUMN default_km_per_day           integer,
  ADD COLUMN default_extra_km_fee         integer,
  ADD COLUMN default_instant_book         boolean,
  ADD CONSTRAINT dealerships_default_driver_fee_range
    CHECK (default_driver_fee_per_day BETWEEN 0 AND 50000),
  ADD CONSTRAINT dealerships_default_weekly_discount_range
    CHECK (default_weekly_discount_pct BETWEEN 0 AND 50),
  ADD CONSTRAINT dealerships_default_monthly_discount_range
    CHECK (default_monthly_discount_pct BETWEEN 0 AND 50),
  ADD CONSTRAINT dealerships_default_deposit_range
    CHECK (default_deposit_amount BETWEEN 0 AND 1000000),
  ADD CONSTRAINT dealerships_default_km_per_day_range
    CHECK (default_km_per_day BETWEEN 50 AND 1000),
  ADD CONSTRAINT dealerships_default_extra_km_fee_range
    CHECK (default_extra_km_fee BETWEEN 0 AND 1000),
  ADD CONSTRAINT dealerships_default_driver_fee_required CHECK (
    default_driver_option IS NULL OR default_driver_option = 'self'
    OR default_driver_fee_per_day IS NOT NULL
  );

CREATE TABLE dealership_default_rules (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships (id) ON DELETE CASCADE,
  rule_key      text NOT NULL,
  custom_text   text,
  fine_amount   integer,
  created_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT dealership_default_rules_rule_key_known CHECK (
    rule_key IN ('no_smoking', 'same_fuel', 'no_intercity', 'no_pets', 'custom')
  ),
  CONSTRAINT dealership_default_rules_custom_text_length
    CHECK (char_length(custom_text) BETWEEN 3 AND 120),
  CONSTRAINT dealership_default_rules_custom_needs_text
    CHECK (rule_key <> 'custom' OR custom_text IS NOT NULL),
  CONSTRAINT dealership_default_rules_fine_range CHECK (fine_amount BETWEEN 0 AND 100000)
);

CREATE INDEX dealership_default_rules_dealership_id_idx
  ON dealership_default_rules (dealership_id);
CREATE UNIQUE INDEX dealership_default_rules_standard_once_idx
  ON dealership_default_rules (dealership_id, rule_key) WHERE rule_key <> 'custom';

-- Down Migration
DROP TABLE IF EXISTS dealership_default_rules;
ALTER TABLE dealerships
  DROP COLUMN IF EXISTS default_driver_option,
  DROP COLUMN IF EXISTS default_driver_fee_per_day,
  DROP COLUMN IF EXISTS default_weekly_discount_pct,
  DROP COLUMN IF EXISTS default_monthly_discount_pct,
  DROP COLUMN IF EXISTS default_deposit_amount,
  DROP COLUMN IF EXISTS default_km_per_day,
  DROP COLUMN IF EXISTS default_extra_km_fee,
  DROP COLUMN IF EXISTS default_instant_book;
