-- Up Migration
CREATE TABLE vehicle_rules (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id  uuid NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
  rule_key    text NOT NULL,
  custom_text text,
  fine_amount integer,
  created_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT vehicle_rules_rule_key_known CHECK (
    rule_key IN ('no_smoking', 'same_fuel', 'no_intercity', 'no_pets', 'custom')
  ),
  CONSTRAINT vehicle_rules_custom_text_length CHECK (char_length(custom_text) BETWEEN 3 AND 120),
  CONSTRAINT vehicle_rules_custom_needs_text CHECK (rule_key <> 'custom' OR custom_text IS NOT NULL),
  CONSTRAINT vehicle_rules_fine_range CHECK (fine_amount BETWEEN 0 AND 100000)
);

CREATE INDEX vehicle_rules_vehicle_id_idx ON vehicle_rules (vehicle_id);
-- Standard rules once per car; custom rules may repeat.
CREATE UNIQUE INDEX vehicle_rules_standard_once_idx
  ON vehicle_rules (vehicle_id, rule_key) WHERE rule_key <> 'custom';

-- Down Migration
DROP TABLE IF EXISTS vehicle_rules;
