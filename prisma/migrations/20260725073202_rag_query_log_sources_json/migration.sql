/*
  Warnings:

  - You are about to drop the column `source_chunk_ids` on the `document_query_logs` table. All the data in the column will be lost.
  - Added the required column `sources` to the `document_query_logs` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "document_query_logs" DROP COLUMN "source_chunk_ids",
ADD COLUMN     "sources" JSONB NOT NULL;
