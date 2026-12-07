-- Least-privilege database roles for production (SECURITY_AUDIT S5).
-- Run once as a superuser or the provider's admin user, after replacing the passwords.
--
--   autolink_owner  owns the schema and runs migrations   → MIGRATION_DATABASE_URL
--   autolink_app    the API: reads and writes rows only    → DATABASE_URL
--
-- The API never creates, alters or drops tables, so a leaked DATABASE_URL or an injection
-- bug cannot change the schema or drop data wholesale.

CREATE ROLE autolink_owner LOGIN PASSWORD 'replace-with-a-long-random-password';
CREATE ROLE autolink_app LOGIN PASSWORD 'replace-with-another-long-random-password';

-- Migration 0001 creates trusted extensions (btree_gist, citext), which needs the database
-- owner. Replace "autolink" with the database name.
ALTER DATABASE autolink OWNER TO autolink_owner;

-- Run the rest connected to the application database.
ALTER SCHEMA public OWNER TO autolink_owner;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO autolink_app;

-- Existing objects (when migrations already ran as autolink_owner).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO autolink_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO autolink_app;

-- Objects that later migrations create.
ALTER DEFAULT PRIVILEGES FOR ROLE autolink_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO autolink_app;
ALTER DEFAULT PRIVILEGES FOR ROLE autolink_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO autolink_app;
