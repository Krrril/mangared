-- Forum reports: one new table, nothing existing is touched.

-- CreateTable
CREATE TABLE "forum_reports" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "topic_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "forum_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "forum_reports_kind_target_id_user_id_key" ON "forum_reports"("kind", "target_id", "user_id");

-- CreateIndex
CREATE INDEX "forum_reports_resolved_at_idx" ON "forum_reports"("resolved_at");

-- AddForeignKey
ALTER TABLE "forum_reports" ADD CONSTRAINT "forum_reports_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "forum_topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "forum_reports" ADD CONSTRAINT "forum_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
