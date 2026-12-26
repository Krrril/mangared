-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'card_approved';
ALTER TYPE "NotificationType" ADD VALUE 'card_rejected';
ALTER TYPE "NotificationType" ADD VALUE 'card_sold';
ALTER TYPE "NotificationType" ADD VALUE 'card_refunded';
ALTER TYPE "NotificationType" ADD VALUE 'card_pending';

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "card_id" TEXT;

