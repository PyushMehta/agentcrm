-- CreateEnum
CREATE TYPE "MergeEntityType" AS ENUM ('CONTACT', 'COMPANY', 'DEAL');

-- CreateEnum
CREATE TYPE "MergeStatus" AS ENUM ('SUCCESS', 'FAILED');

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "duplicate_detection_rules" JSONB;

-- CreateTable
CREATE TABLE "merge_history" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "entity_type" "MergeEntityType" NOT NULL,
    "source_id" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "merged_by_id" TEXT NOT NULL,
    "fields_kept" JSONB NOT NULL,
    "fields_discarded" JSONB,
    "status" "MergeStatus" NOT NULL,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "merge_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "merge_history_organization_id_entity_type_created_at_idx" ON "merge_history"("organization_id", "entity_type", "created_at");

-- CreateIndex
CREATE INDEX "merge_history_organization_id_source_id_target_id_idx" ON "merge_history"("organization_id", "source_id", "target_id");

-- AddForeignKey
ALTER TABLE "merge_history" ADD CONSTRAINT "merge_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merge_history" ADD CONSTRAINT "merge_history_merged_by_id_fkey" FOREIGN KEY ("merged_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
