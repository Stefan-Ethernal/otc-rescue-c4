-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "role" AS ENUM ('TRADER', 'APPROVER', 'ADMIN');

-- CreateEnum
CREATE TYPE "side" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "asset" AS ENUM ('BTC', 'ETH', 'USDC');

-- CreateEnum
CREATE TYPE "case_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SETTLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "case_event_type" AS ENUM ('CREATED', 'APPROVED', 'REJECTED', 'SETTLED', 'CANCELLED');

-- CreateTable
CREATE TABLE "team" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "role" NOT NULL,
    "team_id" TEXT,
    "password_hash" TEXT NOT NULL,

    CONSTRAINT "app_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "token_hash" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "signed_in_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "sign_in_failure" (
    "email" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "sign_in_failure_pkey" PRIMARY KEY ("email")
);

-- CreateTable
CREATE TABLE "sign_in_lock" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "locked_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sign_in_lock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "desk" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "min" DECIMAL(14,2) NOT NULL,
    "max" DECIMAL(14,2) NOT NULL,
    "currencies" TEXT[],
    "perimeter" TEXT[],
    "has_agreement" BOOLEAN NOT NULL,
    "timezone" TEXT NOT NULL,
    "cutoff" TEXT NOT NULL,
    "open_limit" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "desk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "desk_fee_tier" (
    "desk_id" TEXT NOT NULL,
    "up_to" DECIMAL(14,2) NOT NULL,
    "fee_pct" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "desk_fee_tier_pkey" PRIMARY KEY ("desk_id","up_to")
);

-- CreateTable
CREATE TABLE "client" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "consent_expires_on" DATE NOT NULL,
    "team_id" TEXT NOT NULL,

    CONSTRAINT "client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trade_case" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "request_id" UUID NOT NULL,
    "status" "case_status" NOT NULL,
    "team_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "desk_id" TEXT NOT NULL,
    "side" "side" NOT NULL,
    "asset" "asset" NOT NULL,
    "currency" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "fee_pct" DECIMAL(5,2) NOT NULL,
    "fee_amount" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" TEXT NOT NULL,

    CONSTRAINT "trade_case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_event" (
    "id" SERIAL NOT NULL,
    "case_id" TEXT NOT NULL,
    "type" "case_event_type" NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,
    "by_id" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "case_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_user_email_key" ON "app_user"("email");

-- CreateIndex
CREATE INDEX "session_signed_in_at_idx" ON "session"("signed_in_at");

-- CreateIndex
CREATE INDEX "sign_in_lock_email_locked_at_idx" ON "sign_in_lock"("email", "locked_at");

-- CreateIndex
CREATE INDEX "client_team_id_idx" ON "client"("team_id");

-- CreateIndex
CREATE UNIQUE INDEX "trade_case_number_key" ON "trade_case"("number");

-- CreateIndex
CREATE INDEX "trade_case_team_id_created_at_number_idx" ON "trade_case"("team_id", "created_at" DESC, "number" DESC);

-- CreateIndex
CREATE INDEX "trade_case_created_at_number_idx" ON "trade_case"("created_at" DESC, "number" DESC);

-- CreateIndex
CREATE INDEX "trade_case_desk_id_currency_status_idx" ON "trade_case"("desk_id", "currency", "status");

-- CreateIndex
CREATE INDEX "trade_case_client_id_idx" ON "trade_case"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "trade_case_created_by_id_request_id_key" ON "trade_case"("created_by_id", "request_id");

-- CreateIndex
CREATE INDEX "case_event_case_id_id_idx" ON "case_event"("case_id", "id");

-- AddForeignKey
ALTER TABLE "app_user" ADD CONSTRAINT "app_user_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desk_fee_tier" ADD CONSTRAINT "desk_fee_tier_desk_id_fkey" FOREIGN KEY ("desk_id") REFERENCES "desk"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client" ADD CONSTRAINT "client_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_case" ADD CONSTRAINT "trade_case_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_case" ADD CONSTRAINT "trade_case_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_case" ADD CONSTRAINT "trade_case_desk_id_fkey" FOREIGN KEY ("desk_id") REFERENCES "desk"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_case" ADD CONSTRAINT "trade_case_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_event" ADD CONSTRAINT "case_event_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "trade_case"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_event" ADD CONSTRAINT "case_event_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules that Prisma's schema language cannot express. The application checks them too; these make sure that no
-- other way into the database breaks them.
ALTER TABLE "app_user"
    ADD CONSTRAINT "app_user_email_lower_case" CHECK ("email" = lower("email")),
    ADD CONSTRAINT "app_user_team_unless_admin" CHECK (("role" = 'ADMIN') = ("team_id" IS NULL));

ALTER TABLE "desk"
    ADD CONSTRAINT "desk_cutoff_is_time" CHECK ("cutoff" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

ALTER TABLE "client"
    ADD CONSTRAINT "client_jurisdiction_is_code" CHECK ("jurisdiction" ~ '^[A-Z]{2}$');

ALTER TABLE "trade_case"
    ADD CONSTRAINT "trade_case_amount_positive" CHECK ("amount" > 0),
    ADD CONSTRAINT "trade_case_currency_is_code" CHECK ("currency" ~ '^[A-Z]{3}$');
