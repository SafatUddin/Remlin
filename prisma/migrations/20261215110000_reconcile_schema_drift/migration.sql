-- Reconcile migration history with schema.prisma.
--
-- These enum values and columns were added directly to the shared database in the past,
-- without a migration file, so a database built only from prisma/migrations (a new
-- environment, CI, a local copy) did not match the schema and the app failed on it.
--
-- Every statement is IF NOT EXISTS: on the production database, which already has all of
-- this, the migration changes nothing. Nothing is dropped or rewritten.

-- AlterEnum
ALTER TYPE "ChannelType" ADD VALUE IF NOT EXISTS 'WOOCOMMERCE';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PROCESSING';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'ON_THE_WAY';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'DELIVERED';

-- AlterTable
ALTER TABLE "Conversation"
  ADD COLUMN IF NOT EXISTS "awaitingQuantityFor" TEXT,
  ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "isSpam" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "orderConfirmationRequested" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "orderConfirmed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "orderSummaryShown" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "rawAttributes" JSONB;
