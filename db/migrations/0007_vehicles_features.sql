-- Up Migration
-- Feature catalogue (seeded) and the many-to-many link to cars.
CREATE TABLE features (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "group" feature_group NOT NULL,
  name    text NOT NULL,
  slug    text NOT NULL,

  CONSTRAINT features_slug_key UNIQUE (slug),
  CONSTRAINT features_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT features_name_length CHECK (char_length(name) BETWEEN 2 AND 60)
);

CREATE TABLE vehicle_features (
  vehicle_id uuid NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
  feature_id uuid NOT NULL REFERENCES features (id),
  PRIMARY KEY (vehicle_id, feature_id)
);

-- Search filter "cars with feature X".
CREATE INDEX vehicle_features_feature_id_idx ON vehicle_features (feature_id);

-- Down Migration
DROP TABLE IF EXISTS vehicle_features;
DROP TABLE IF EXISTS features;
