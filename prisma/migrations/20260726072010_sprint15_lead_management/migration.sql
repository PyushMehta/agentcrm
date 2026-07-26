-- AlterTable
ALTER TABLE "contacts" ADD COLUMN     "converted_at" TIMESTAMP(3),
ADD COLUMN     "lead_score" INTEGER;

-- CreateIndex
CREATE INDEX "contacts_organization_id_status_lead_score_idx" ON "contacts"("organization_id", "status", "lead_score" DESC);

-- CreateIndex
CREATE INDEX "contacts_organization_id_status_converted_at_idx" ON "contacts"("organization_id", "status", "converted_at" DESC);
