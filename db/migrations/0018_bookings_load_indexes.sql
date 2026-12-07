-- Up Migration
-- Phase 16 load tests (10,000 cars, 50,000 bookings): the car page spent most of
-- its time in two read models.

-- A car's completed trips (vehicle_trip_counts), open bookings (admin, removal):
-- without this every lookup scanned all bookings.
CREATE INDEX bookings_vehicle_status_idx ON bookings (vehicle_id, status);

-- A dealership's recent requests (dealership_stats response rate and time).
CREATE INDEX bookings_dealership_created_idx ON bookings (dealership_id, created_at);

-- "Was this booking a request?" (the first event goes to pending): without it the
-- planner hashed every booking event to answer for a few hundred bookings.
CREATE INDEX booking_events_request_idx ON booking_events (booking_id)
  WHERE from_status IS NULL AND to_status = 'pending';

-- Same columns and numbers as 0016, but the recent-requests part is computed per
-- dealership (LATERAL) instead of for every dealership before filtering.
CREATE OR REPLACE VIEW dealership_stats AS
SELECT
  d.id AS dealership_id,
  d.created_at AS member_since,
  (SELECT count(*)::integer FROM bookings b
    WHERE b.dealership_id = d.id AND b.status = 'completed') AS trips_completed,
  rq.response_rate_pct,
  rq.avg_response_minutes,
  (SELECT count(*)::integer FROM reviews rv WHERE rv.dealership_id = d.id) AS review_count,
  (SELECT round(avg(rv.rating), 2) FROM reviews rv WHERE rv.dealership_id = d.id) AS avg_rating
FROM dealerships d
LEFT JOIN LATERAL (
  SELECT
    round(
      100.0 * count(*) FILTER (WHERE r.responded_at IS NOT NULL)
      / nullif(count(*) FILTER (WHERE r.responded_at IS NOT NULL OR r.status = 'expired'), 0)
    )::integer AS response_rate_pct,
    round(extract(epoch FROM avg(r.responded_at - r.created_at)) / 60)::integer
      AS avg_response_minutes
  FROM bookings r
  WHERE r.dealership_id = d.id
    AND r.created_at >= now() - interval '90 days'
    AND EXISTS (
      SELECT 1 FROM booking_events e
      WHERE e.booking_id = r.id AND e.from_status IS NULL AND e.to_status = 'pending'
    )
) rq ON true;

-- Down Migration
CREATE OR REPLACE VIEW dealership_stats AS
WITH requests AS (
  SELECT b.dealership_id, b.status, b.created_at, b.responded_at
  FROM bookings b
  WHERE b.created_at >= now() - interval '90 days'
    AND EXISTS (
      SELECT 1 FROM booking_events e
      WHERE e.booking_id = b.id AND e.from_status IS NULL AND e.to_status = 'pending'
    )
)
SELECT
  d.id AS dealership_id,
  d.created_at AS member_since,
  (SELECT count(*)::integer FROM bookings b
    WHERE b.dealership_id = d.id AND b.status = 'completed') AS trips_completed,
  (SELECT round(
      100.0 * count(*) FILTER (WHERE r.responded_at IS NOT NULL)
      / nullif(count(*) FILTER (WHERE r.responded_at IS NOT NULL OR r.status = 'expired'), 0)
    )::integer
    FROM requests r WHERE r.dealership_id = d.id) AS response_rate_pct,
  (SELECT round(extract(epoch FROM avg(r.responded_at - r.created_at)) / 60)::integer
    FROM requests r
    WHERE r.dealership_id = d.id AND r.responded_at IS NOT NULL) AS avg_response_minutes,
  (SELECT count(*)::integer FROM reviews rv WHERE rv.dealership_id = d.id) AS review_count,
  (SELECT round(avg(rv.rating), 2) FROM reviews rv WHERE rv.dealership_id = d.id) AS avg_rating
FROM dealerships d;

DROP INDEX IF EXISTS booking_events_request_idx;
DROP INDEX IF EXISTS bookings_dealership_created_idx;
DROP INDEX IF EXISTS bookings_vehicle_status_idx;
