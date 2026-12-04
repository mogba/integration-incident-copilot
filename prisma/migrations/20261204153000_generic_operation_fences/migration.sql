ALTER TABLE "ingestion_fences" RENAME TO "operation_fences";
ALTER TABLE "operation_fences" RENAME COLUMN "source" TO "resource_key";
ALTER TABLE "operation_fences" RENAME CONSTRAINT "ingestion_fences_pkey" TO "operation_fences_pkey";
