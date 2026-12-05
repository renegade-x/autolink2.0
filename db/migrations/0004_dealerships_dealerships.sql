-- Up Migration
-- One dealership per dealer user. Profile fields start empty at sign-up (onboarding
-- fills them); the app requires them all before a car can be published.
CREATE TABLE dealerships (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users (id),
  business_name text,
  logo_url      text,
  address_line  text,
  area          text,
  city          text,
  phone         text,
  opening_hours text,
  about         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT dealerships_user_id_key UNIQUE (user_id),
  CONSTRAINT dealerships_business_name_length CHECK (char_length(business_name) BETWEEN 2 AND 80),
  CONSTRAINT dealerships_address_line_length CHECK (char_length(address_line) BETWEEN 5 AND 160),
  CONSTRAINT dealerships_area_length CHECK (char_length(area) BETWEEN 2 AND 60),
  CONSTRAINT dealerships_city_supported CHECK (
    city IN ('Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar')
  ),
  CONSTRAINT dealerships_phone_format CHECK (phone ~ '^\+?[0-9]{10,15}$'),
  CONSTRAINT dealerships_opening_hours_length CHECK (char_length(opening_hours) BETWEEN 2 AND 120),
  CONSTRAINT dealerships_about_length CHECK (char_length(about) <= 1000)
);

CREATE INDEX dealerships_city_idx ON dealerships (city);

CREATE TRIGGER dealerships_set_updated_at
  BEFORE UPDATE ON dealerships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE IF EXISTS dealerships;
