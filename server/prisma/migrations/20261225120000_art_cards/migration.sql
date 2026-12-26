-- CreateTable
CREATE TABLE "art_cards" (
    "id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "image_url" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "supply" INTEGER,
    "sold" INTEGER NOT NULL DEFAULT 0,
    "official" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reject_reason" TEXT,
    "fee_paid" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),

    CONSTRAINT "art_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "art_card_owners" (
    "id" TEXT NOT NULL,
    "card_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "serial" INTEGER NOT NULL,
    "price_paid" INTEGER NOT NULL,
    "author_share" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "art_card_owners_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "art_cards_author_id_idx" ON "art_cards"("author_id");

-- CreateIndex
CREATE INDEX "art_cards_status_created_at_idx" ON "art_cards"("status", "created_at");

-- CreateIndex
CREATE INDEX "art_card_owners_user_id_idx" ON "art_card_owners"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "art_card_owners_card_id_user_id_key" ON "art_card_owners"("card_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "art_card_owners_card_id_serial_key" ON "art_card_owners"("card_id", "serial");

-- AddForeignKey
ALTER TABLE "art_cards" ADD CONSTRAINT "art_cards_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "author_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "art_card_owners" ADD CONSTRAINT "art_card_owners_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "art_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "art_card_owners" ADD CONSTRAINT "art_card_owners_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

