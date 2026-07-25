-- Sprint 3: Companies Module
--
-- Hand-ordered (not a raw `prisma migrate dev` diff) to safely migrate
-- existing data: Prisma's own diff drops `contacts.company_name` in the
-- same statement it adds `contacts.company_id`, which would silently
-- destroy every existing company name on this table. This migration
-- instead: creates the new tables, backfills a real Company row for every
-- distinct (organization, company_name) pair, repoints every Contact at
-- its new Company, and only THEN drops the old column. See README.md
-- "Migration notes" for the full explanation.

-- ============================================================================
-- 1. New enum + tables
-- ============================================================================

-- CreateEnum
CREATE TYPE "CompanyIndustry" AS ENUM ('TECHNOLOGY', 'FINANCE', 'HEALTHCARE', 'RETAIL', 'MANUFACTURING', 'EDUCATION', 'REAL_ESTATE', 'HOSPITALITY', 'MEDIA', 'CONSULTING', 'GOVERNMENT', 'NONPROFIT', 'OTHER');

-- CreateTable
CREATE TABLE "companies" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legal_name" TEXT,
    "website" TEXT,
    "domain" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "industry" "CompanyIndustry",
    "employee_count" INTEGER,
    "annual_revenue" BIGINT,
    "description" TEXT,
    "linkedin" TEXT,
    "twitter" TEXT,
    "address_line1" TEXT,
    "address_line2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT,
    "postal_code" TEXT,
    "timezone" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_tags" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "company_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_tag_assignments" (
    "company_id" TEXT NOT NULL,
    "tag_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_tag_assignments_pkey" PRIMARY KEY ("company_id","tag_id")
);

-- CreateIndex
CREATE INDEX "companies_organization_id_deleted_at_idx" ON "companies"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "companies_organization_id_industry_idx" ON "companies"("organization_id", "industry");

-- CreateIndex
CREATE INDEX "companies_organization_id_country_idx" ON "companies"("organization_id", "country");

-- CreateIndex
CREATE INDEX "companies_organization_id_employee_count_idx" ON "companies"("organization_id", "employee_count");

-- CreateIndex
CREATE INDEX "companies_organization_id_name_idx" ON "companies"("organization_id", "name");

-- CreateIndex
CREATE INDEX "companies_organization_id_created_at_idx" ON "companies"("organization_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "companies_organization_id_domain_key" ON "companies"("organization_id", "domain");

-- CreateIndex
CREATE INDEX "company_tags_organization_id_idx" ON "company_tags"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "company_tags_organization_id_name_key" ON "company_tags"("organization_id", "name");

-- CreateIndex
CREATE INDEX "company_tag_assignments_tag_id_idx" ON "company_tag_assignments"("tag_id");

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_tags" ADD CONSTRAINT "company_tags_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_tags" ADD CONSTRAINT "company_tags_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_tag_assignments" ADD CONSTRAINT "company_tag_assignments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_tag_assignments" ADD CONSTRAINT "company_tag_assignments_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "company_tags"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- 2. Add the new nullable FK column on contacts (company_name still present)
-- ============================================================================

-- AlterTable
ALTER TABLE "contacts" ADD COLUMN "company_id" TEXT;

-- ============================================================================
-- 3. Data migration: backfill Company rows from distinct company_name
--    values, then point every Contact at its new Company.
-- ============================================================================

-- One Company per distinct (organization_id, company_name), including
-- soft-deleted contacts (their company data is still real data). Attributed
-- to whichever contact in the group was created first, for a deterministic,
-- reasonable createdBy.
INSERT INTO "companies" ("id", "organization_id", "created_by_id", "name", "created_at", "updated_at")
SELECT gen_random_uuid(), grouped.organization_id, grouped.created_by_id, grouped.company_name, now(), now()
FROM (
    SELECT DISTINCT ON (organization_id, company_name)
        organization_id, company_name, created_by_id
    FROM "contacts"
    WHERE company_name IS NOT NULL
    ORDER BY organization_id, company_name, created_at ASC
) AS grouped;

-- Repoint every migrated Contact at its new Company row.
UPDATE "contacts" AS c
SET "company_id" = comp."id"
FROM "companies" AS comp
WHERE c."company_name" IS NOT NULL
  AND c."organization_id" = comp."organization_id"
  AND c."company_name" = comp."name";

-- ============================================================================
-- 4. Drop the now-migrated free-text column and finish wiring company_id
-- ============================================================================

-- AlterTable
ALTER TABLE "contacts" DROP COLUMN "company_name";

-- CreateIndex
CREATE INDEX "contacts_organization_id_company_id_idx" ON "contacts"("organization_id", "company_id");

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
