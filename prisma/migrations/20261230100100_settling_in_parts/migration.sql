-- AlterTable
ALTER TABLE "trade_case" ADD COLUMN "settled_amount" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "case_event" ADD COLUMN "amount" DECIMAL(14,2);

-- What was settled before was settled as a whole, by the one event `SETTLED` that the case has.
UPDATE "case_event" e SET "amount" = c."amount"
FROM "trade_case" c
WHERE c."id" = e."case_id" AND e."type" = 'SETTLED';

UPDATE "trade_case" SET "settled_amount" = "amount" WHERE "status" = 'SETTLED';

-- Rules that Prisma's schema language cannot express. The application checks them too; these make sure that no
-- other way into the database breaks them, an old version of the application included.
ALTER TABLE "trade_case"
    ADD CONSTRAINT "trade_case_settled_amount_fits_status" CHECK (
        CASE "status"
            WHEN 'SETTLED' THEN "settled_amount" = "amount"
            WHEN 'PARTIALLY_SETTLED' THEN "settled_amount" > 0 AND "settled_amount" < "amount"
            ELSE "settled_amount" = 0
        END);

ALTER TABLE "case_event"
    ADD CONSTRAINT "case_event_amount_of_settlement" CHECK (
        CASE WHEN "type" = 'SETTLED' THEN "amount" IS NOT NULL AND "amount" > 0 ELSE "amount" IS NULL END);

-- Nobody approves a case twice.
CREATE UNIQUE INDEX "case_event_one_approval_per_person" ON "case_event"("case_id", "by_id") WHERE "type" = 'APPROVED';
