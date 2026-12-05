-- Up Migration
-- Timeline of every status change (PRD 5.8). from_status is NULL for creation.
CREATE TABLE booking_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  uuid NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  from_status booking_status,
  to_status   booking_status NOT NULL,
  actor_id    uuid REFERENCES users (id),
  actor_role  text NOT NULL,
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT booking_events_actor_role_known CHECK (
    actor_role IN ('customer', 'dealer', 'admin', 'system')
  ),
  CONSTRAINT booking_events_actor_present CHECK (actor_role = 'system' OR actor_id IS NOT NULL),
  CONSTRAINT booking_events_note_length CHECK (char_length(note) <= 200),
  CONSTRAINT booking_events_status_changes CHECK (from_status IS DISTINCT FROM to_status)
);

CREATE INDEX booking_events_booking_created_idx ON booking_events (booking_id, created_at);

-- Down Migration
DROP TABLE IF EXISTS booking_events;
