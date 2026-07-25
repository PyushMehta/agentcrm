-- CreateEnum
CREATE TYPE "WorkflowEvent" AS ENUM ('DEAL_CREATED', 'DEAL_UPDATED', 'DEAL_STAGE_CHANGED', 'COMPANY_CREATED', 'CONTACT_CREATED');

-- CreateEnum
CREATE TYPE "WorkflowActionType" AS ENUM ('CREATE_ACTIVITY', 'GENERATE_AI_EMAIL', 'GENERATE_AI_NEXT_ACTION');

-- CreateTable
CREATE TABLE "workflows" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "event" "WorkflowEvent" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "conditions" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "workflows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_actions" (
    "id" TEXT NOT NULL,
    "workflow_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "type" "WorkflowActionType" NOT NULL,
    "order" INTEGER NOT NULL,
    "config" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "workflows_organization_id_deleted_at_idx" ON "workflows"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "workflows_organization_id_event_enabled_idx" ON "workflows"("organization_id", "event", "enabled");

-- CreateIndex
CREATE INDEX "workflow_actions_organization_id_idx" ON "workflow_actions"("organization_id");

-- CreateIndex
CREATE INDEX "workflow_actions_workflow_id_order_idx" ON "workflow_actions"("workflow_id", "order");

-- AddForeignKey
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_actions" ADD CONSTRAINT "workflow_actions_workflow_id_fkey" FOREIGN KEY ("workflow_id") REFERENCES "workflows"("id") ON DELETE CASCADE ON UPDATE CASCADE;
