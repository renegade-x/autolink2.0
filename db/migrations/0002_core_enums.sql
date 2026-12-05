-- Up Migration
-- Values mirror packages/shared/src/constants.js; a test checks they stay in sync.
CREATE TYPE user_role AS ENUM ('customer', 'dealer', 'admin');
CREATE TYPE user_status AS ENUM ('active', 'suspended');
CREATE TYPE vehicle_category AS ENUM ('suv', 'sedan', 'hatchback', 'luxury', 'van', 'pickup');
CREATE TYPE transmission AS ENUM ('automatic', 'manual');
CREATE TYPE fuel_type AS ENUM ('petrol', 'diesel', 'hybrid', 'electric');
CREATE TYPE driver_option AS ENUM ('self', 'driver', 'both');
CREATE TYPE vehicle_status AS ENUM ('draft', 'active', 'paused', 'archived', 'removed');
CREATE TYPE booking_status AS ENUM (
  'pending', 'confirmed', 'active', 'completed', 'declined', 'cancelled', 'expired'
);
CREATE TYPE payment_method AS ENUM ('card', 'cash');
CREATE TYPE payment_status AS ENUM ('authorised', 'paid', 'due_at_pickup', 'refunded', 'void');
CREATE TYPE feature_group AS ENUM ('comfort', 'safety', 'connectivity', 'family');

-- Down Migration
DROP TYPE IF EXISTS feature_group;
DROP TYPE IF EXISTS payment_status;
DROP TYPE IF EXISTS payment_method;
DROP TYPE IF EXISTS booking_status;
DROP TYPE IF EXISTS vehicle_status;
DROP TYPE IF EXISTS driver_option;
DROP TYPE IF EXISTS fuel_type;
DROP TYPE IF EXISTS transmission;
DROP TYPE IF EXISTS vehicle_category;
DROP TYPE IF EXISTS user_status;
DROP TYPE IF EXISTS user_role;
