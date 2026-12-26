-- AlterTable
ALTER TABLE "users" ADD COLUMN "owned_frames" TEXT[] DEFAULT ARRAY[]::TEXT[];
