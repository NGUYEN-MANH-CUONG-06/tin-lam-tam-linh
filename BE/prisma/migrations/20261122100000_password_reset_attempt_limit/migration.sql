ALTER TABLE "password_reset_tokens"
ADD COLUMN "attempt_count" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "password_reset_tokens"
ADD CONSTRAINT "password_reset_tokens_attempt_count_check"
CHECK ("attempt_count" BETWEEN 0 AND 5);
