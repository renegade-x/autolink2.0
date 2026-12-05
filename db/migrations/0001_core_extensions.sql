-- Up Migration
-- btree_gist: lets exclusion constraints combine uuid equality with daterange overlap.
-- citext: case-insensitive email uniqueness. Both are trusted extensions, so the
-- database owner can create them without superuser rights.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS citext;

-- Keeps updated_at honest on every UPDATE; attached per table.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Down Migration
DROP FUNCTION IF EXISTS set_updated_at();
DROP EXTENSION IF EXISTS citext;
DROP EXTENSION IF EXISTS btree_gist;
