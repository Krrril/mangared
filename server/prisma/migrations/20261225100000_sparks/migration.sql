-- AlterTable
ALTER TABLE "users" ADD COLUMN     "daily_streak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "last_daily_at" TIMESTAMP(3),
ADD COLUMN     "sparks" INTEGER NOT NULL DEFAULT 0;

