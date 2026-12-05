-- Up Migration
-- Storage keys (not URLs) for the three WebP widths; lib/storage.js turns keys into URLs.
CREATE TABLE vehicle_images (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
  position   smallint NOT NULL,
  is_cover   boolean NOT NULL DEFAULT false,
  key_400    text NOT NULL,
  key_800    text NOT NULL,
  key_1600   text NOT NULL,
  width      integer NOT NULL,
  height     integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT vehicle_images_position_range CHECK (position BETWEEN 0 AND 9),
  CONSTRAINT vehicle_images_size_positive CHECK (width > 0 AND height > 0),
  -- Deferrable so a reorder can swap positions inside one transaction.
  CONSTRAINT vehicle_images_vehicle_position_key UNIQUE (vehicle_id, position)
    DEFERRABLE INITIALLY IMMEDIATE
);

-- At most one cover per car.
CREATE UNIQUE INDEX vehicle_images_one_cover_idx ON vehicle_images (vehicle_id) WHERE is_cover;

-- Down Migration
DROP TABLE IF EXISTS vehicle_images;
