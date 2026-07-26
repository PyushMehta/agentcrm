-- CreateEnum
CREATE TYPE "DataImportEntityType" AS ENUM ('CONTACT', 'COMPANY', 'DEAL');

-- CreateEnum
CREATE TYPE "DataImportStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED');

-- CreateTable
CREATE TABLE "data_imports" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "entity_type" "DataImportEntityType" NOT NULL,
    "record_count" INTEGER NOT NULL,
    "status" "DataImportStatus" NOT NULL,
    "field_mapping" JSONB NOT NULL,
    "mapping_name" TEXT,
    "errors_summary" TEXT,
    "errors_detail" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "field_mappings" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "entity_type" "DataImportEntityType" NOT NULL,
    "mapping" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "field_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "data_imports_organization_id_created_at_idx" ON "data_imports"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "data_imports_organization_id_status_idx" ON "data_imports"("organization_id", "status");

-- CreateIndex
CREATE INDEX "field_mappings_organization_id_entity_type_idx" ON "field_mappings"("organization_id", "entity_type");

-- CreateIndex
CREATE UNIQUE INDEX "field_mappings_organization_id_name_entity_type_key" ON "field_mappings"("organization_id", "name", "entity_type");

-- AddForeignKey
ALTER TABLE "data_imports" ADD CONSTRAINT "data_imports_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_imports" ADD CONSTRAINT "data_imports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "field_mappings" ADD CONSTRAINT "field_mappings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
