-- Up Migration
-- In-app notifications, written in the same transaction as the event that causes them.
CREATE TABLE notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type       text NOT NULL,
  title      text NOT NULL,
  body       text NOT NULL,
  link       text,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT notifications_type_format CHECK (type ~ '^[a-z]+\.[a-z]+$'),
  CONSTRAINT notifications_title_length CHECK (char_length(title) BETWEEN 1 AND 120),
  CONSTRAINT notifications_body_length CHECK (char_length(body) BETWEEN 1 AND 500),
  CONSTRAINT notifications_link_relative CHECK (link ~ '^/')
);

-- Unread count and newest-first list per user.
CREATE INDEX notifications_user_read_created_idx
  ON notifications (user_id, read_at, created_at DESC);

-- Down Migration
DROP TABLE IF EXISTS notifications;
