-- Up Migration
-- Read models (ARCHITECTURE 7.3). Plain views; materialise only if load tests need it.

CREATE VIEW vehicle_rating_stats AS
SELECT
  vehicle_id,
  count(*)::integer AS review_count,
  round(avg(rating), 2) AS avg_rating,
  round(avg(cleanliness), 2) AS avg_cleanliness,
  round(avg(condition), 2) AS avg_condition,
  round(avg(communication), 2) AS avg_communication,
  round(avg(value), 2) AS avg_value
FROM reviews
GROUP BY vehicle_id;

CREATE VIEW vehicle_trip_counts AS
SELECT vehicle_id, count(*)::integer AS trip_count
FROM bookings
WHERE status = 'completed'
GROUP BY vehicle_id;

-- Response rate (PRD glossary): of request-to-book bookings created in the last
-- 90 days that reached an outcome (answered or expired), the share the dealer
-- answered. Instant bookings never wait for an answer, so they are left out.
CREATE VIEW dealership_stats AS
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

-- Down Migration
DROP VIEW IF EXISTS dealership_stats;
DROP VIEW IF EXISTS vehicle_trip_counts;
DROP VIEW IF EXISTS vehicle_rating_stats;
