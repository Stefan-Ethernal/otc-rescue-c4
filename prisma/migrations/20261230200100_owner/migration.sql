-- At first a case is owned by the person who created it, also a case that exists already.
ALTER TABLE "trade_case" ADD COLUMN "owner_id" TEXT;
UPDATE "trade_case" SET "owner_id" = "created_by_id";
ALTER TABLE "trade_case" ALTER COLUMN "owner_id" SET NOT NULL;

-- AlterTable
ALTER TABLE "case_event" ADD COLUMN "to_id" TEXT;

-- CreateIndex
CREATE INDEX "trade_case_owner_id_idx" ON "trade_case"("owner_id");

-- AddForeignKey
ALTER TABLE "trade_case" ADD CONSTRAINT "trade_case_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_event" ADD CONSTRAINT "case_event_to_id_fkey" FOREIGN KEY ("to_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A rule that Prisma's schema language cannot express: exactly a handover has somebody who takes the case over.
ALTER TABLE "case_event"
    ADD CONSTRAINT "case_event_receiver_of_handover" CHECK (("type" = 'HANDED_OVER') = ("to_id" IS NOT NULL));
