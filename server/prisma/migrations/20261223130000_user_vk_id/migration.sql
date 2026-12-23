-- Вход через VK ID: идентификатор пользователя VK (необязательный, уникальный).
ALTER TABLE "users" ADD COLUMN "vk_id" TEXT;
CREATE UNIQUE INDEX "users_vk_id_key" ON "users"("vk_id");
