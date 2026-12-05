-- Up Migration
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         citext NOT NULL,
  password_hash text NOT NULL,
  full_name     text NOT NULL,
  phone         text,
  avatar_url    text,
  role          user_role NOT NULL,
  status        user_status NOT NULL DEFAULT 'active',
  -- Bumped on suspension or password change; JWTs carry it, so old sessions die.
  token_version integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT users_email_key UNIQUE (email),
  CONSTRAINT users_email_length CHECK (char_length(email) <= 254),
  CONSTRAINT users_full_name_length CHECK (
    char_length(full_name) BETWEEN 2 AND 50 AND full_name = btrim(full_name)
  ),
  CONSTRAINT users_phone_format CHECK (phone ~ '^\+?[0-9]{10,15}$'),
  CONSTRAINT users_token_version_positive CHECK (token_version >= 0)
);

CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE IF EXISTS users;
