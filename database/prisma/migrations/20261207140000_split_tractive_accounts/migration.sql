-- CreateTable
CREATE TABLE "tractive_accounts" (
    "user_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "tractive_user_id" TEXT,
    "session_token" TEXT,
    "session_expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tractive_accounts_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "tractive_accounts" ADD CONSTRAINT "tractive_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- MoveData
INSERT INTO "tractive_accounts" ("user_id", "email", "password", "tractive_user_id", "session_token", "session_expires_at", "updated_at")
SELECT "id", "tractive_email", "tractive_password", "tractive_user_id", "tractive_session_token", "tractive_session_expires_at", CURRENT_TIMESTAMP
FROM "users"
WHERE "tractive_email" IS NOT NULL AND "tractive_password" IS NOT NULL;

-- AlterTable
ALTER TABLE "users" DROP COLUMN "tractive_email",
DROP COLUMN "tractive_password",
DROP COLUMN "tractive_session_expires_at",
DROP COLUMN "tractive_session_token",
DROP COLUMN "tractive_user_id";
