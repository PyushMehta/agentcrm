-- CreateEnum
CREATE TYPE "CustomFieldEntityType" AS ENUM ('CONTACT', 'COMPANY', 'DEAL');

-- CreateEnum
CREATE TYPE "CustomFieldType" AS ENUM ('TEXT', 'NUMBER', 'DATE', 'SELECT', 'CHECKBOX', 'EMAIL', 'URL', 'PHONE');

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "custom_fields" JSONB;

-- AlterTable
ALTER TABLE "contacts" ADD COLUMN     "custom_fields" JSONB;

-- AlterTable
ALTER TABLE "deals" ADD COLUMN     "custom_fields" JSONB;

-- CreateTable
CREATE TABLE "custom_fields" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "entity_type" "CustomFieldEntityType" NOT NULL,
    "type" "CustomFieldType" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "min_length" INTEGER,
    "max_length" INTEGER,
    "min_value" INTEGER,
    "max_value" INTEGER,
    "options" JSONB,
    "default_value" TEXT,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "help_text" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "custom_fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_objects" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "custom_objects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "custom_fields_organization_id_entity_type_idx" ON "custom_fields"("organization_id", "entity_type");

-- CreateIndex
CREATE UNIQUE INDEX "custom_fields_organization_id_entity_type_name_key" ON "custom_fields"("organization_id", "entity_type", "name");

-- CreateIndex
CREATE UNIQUE INDEX "custom_objects_organization_id_name_key" ON "custom_objects"("organization_id", "name");

-- AddForeignKey
ALTER TABLE "custom_fields" ADD CONSTRAINT "custom_fields_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_objects" ADD CONSTRAINT "custom_objects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
