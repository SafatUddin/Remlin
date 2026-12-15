-- Order.status defaults to PROCESSING (schema.prisma). Kept in its own migration because
-- Postgres won't let a newly added enum value be used in the same transaction that added it
-- (PROCESSING is added by 20261215110000_reconcile_schema_drift on a fresh database).
-- Already the default in production, so this is a no-op there.
ALTER TABLE "Order" ALTER COLUMN "status" SET DEFAULT 'PROCESSING';
