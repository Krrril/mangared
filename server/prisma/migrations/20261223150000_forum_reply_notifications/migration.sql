-- Notifications about replies in forum topics: one new enum value and one nullable column.
-- The new value is not used inside this migration (Postgres does not allow that).

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'forum_reply';

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN "topic_id" TEXT;
