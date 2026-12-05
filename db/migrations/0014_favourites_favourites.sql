-- Up Migration
CREATE TABLE favourites (
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, vehicle_id)
);

-- Down Migration
DROP TABLE IF EXISTS favourites;
