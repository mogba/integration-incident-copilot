-- CreateEnum
CREATE TYPE "ingestion_state" AS ENUM ('processing', 'success', 'success_partial', 'failure');

-- CreateTable
CREATE TABLE "ingestion_inbox" (
    "id" SERIAL NOT NULL,
    "date_start" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_end" TIMESTAMPTZ(3),
    "source" TEXT NOT NULL,
    "source_link" TEXT,
    "state" "ingestion_state" NOT NULL DEFAULT 'processing',
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "failure_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ingestion_inbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ingestion_inbox_errors" (
    "id" SERIAL NOT NULL,
    "ingestion_id" INTEGER NOT NULL,
    "record" JSONB,
    "errors" JSONB NOT NULL,

    CONSTRAINT "ingestion_inbox_errors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ingestion_inbox_errors_ingestion_id_idx" ON "ingestion_inbox_errors"("ingestion_id");

-- AddForeignKey
ALTER TABLE "ingestion_inbox_errors" ADD CONSTRAINT "ingestion_inbox_errors_ingestion_id_fkey" FOREIGN KEY ("ingestion_id") REFERENCES "ingestion_inbox"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
