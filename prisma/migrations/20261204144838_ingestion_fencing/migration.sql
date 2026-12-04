-- CreateTable
CREATE TABLE "ingestion_fences" (
    "source" TEXT NOT NULL,
    "generation" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "ingestion_fences_pkey" PRIMARY KEY ("source")
);
