-- PostGIS: geospatial columns and indexes derived from the Decimal coordinates.
--
-- Prisma does not model PostGIS types natively, so latitude/longitude stay the
-- source of truth in Prisma and this migration keeps a geography column in sync
-- with a trigger. Application distance maths uses the same haversine formula, so
-- both agree; the PostGIS column is what makes radius queries and map layers fast.

CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE "pharmacies"
  ADD COLUMN IF NOT EXISTS "geom" geography(Point, 4326);

ALTER TABLE "addresses"
  ADD COLUMN IF NOT EXISTS "geom" geography(Point, 4326);

UPDATE "pharmacies"
SET "geom" = ST_SetSRID(ST_MakePoint("longitude"::double precision, "latitude"::double precision), 4326)::geography
WHERE "geom" IS NULL;

UPDATE "addresses"
SET "geom" = ST_SetSRID(ST_MakePoint("longitude"::double precision, "latitude"::double precision), 4326)::geography
WHERE "geom" IS NULL;

CREATE OR REPLACE FUNCTION dawa_sync_geom() RETURNS trigger AS $$
BEGIN
  NEW."geom" := ST_SetSRID(ST_MakePoint(NEW."longitude"::double precision, NEW."latitude"::double precision), 4326)::geography;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pharmacies_sync_geom ON "pharmacies";
CREATE TRIGGER pharmacies_sync_geom
  BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "pharmacies"
  FOR EACH ROW EXECUTE FUNCTION dawa_sync_geom();

DROP TRIGGER IF EXISTS addresses_sync_geom ON "addresses";
CREATE TRIGGER addresses_sync_geom
  BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "addresses"
  FOR EACH ROW EXECUTE FUNCTION dawa_sync_geom();

CREATE INDEX IF NOT EXISTS pharmacies_geom_gix ON "pharmacies" USING GIST ("geom");
CREATE INDEX IF NOT EXISTS addresses_geom_gix ON "addresses" USING GIST ("geom");
