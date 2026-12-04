-- CreateTable
CREATE TABLE "editions" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "title" VARCHAR(32) NOT NULL,
    "subtitle" TEXT,
    "type" JSONB,
    "work_id" INTEGER,
    "identifiers" JSONB,
    "isbn_10" JSONB,
    "isbn_13" JSONB,
    "lccn" JSONB,
    "ocaid" TEXT,
    "oclc_numbers" JSONB,
    "local_id" JSONB,
    "covers" JSONB,
    "links" JSONB,
    "languages" JSONB,
    "translated_from" JSONB,
    "translation_of" TEXT,
    "by_statement" TEXT,
    "weight" TEXT,
    "edition_name" TEXT,
    "number_of_pages" INTEGER,
    "pagination" TEXT,
    "physical_dimensions" TEXT,
    "physical_format" TEXT,
    "copyright_date" TEXT,
    "publish_country" TEXT,
    "publish_date" TEXT,
    "publish_places" JSONB,
    "publishers" JSONB,
    "contributions" JSONB,
    "dewey_decimal_class" JSONB,
    "genres" JSONB,
    "lc_classifications" JSONB,
    "other_titles" JSONB,
    "series" JSONB,
    "source_records" JSONB,
    "subjects" JSONB,
    "work_titles" JSONB,
    "table_of_contents" JSONB,
    "description" JSONB,
    "first_sentence" JSONB,
    "notes" JSONB,
    "classifications" JSONB,
    "revision" INTEGER,
    "latest_revision" INTEGER,
    "created" JSONB,
    "created_at" TIMESTAMPTZ(3),
    "last_modified" JSONB,
    "last_modified_at" TIMESTAMPTZ(3),

    CONSTRAINT "editions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "authors" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" JSONB,
    "alternate_names" JSONB,
    "bio" JSONB,
    "birth_date" TEXT,
    "death_date" TEXT,
    "date" TEXT,
    "entity_type" TEXT,
    "fuller_name" TEXT,
    "personal_name" TEXT,
    "title" TEXT,
    "photos" JSONB,
    "links" JSONB,
    "remote_ids" JSONB,
    "revision" INTEGER,
    "latest_revision" INTEGER,
    "created" JSONB,
    "created_at" TIMESTAMPTZ(3),
    "last_modified" JSONB,
    "last_modified_at" TIMESTAMPTZ(3),

    CONSTRAINT "authors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "works" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "type" JSONB,
    "covers" JSONB,
    "links" JSONB,
    "lc_classifications" JSONB,
    "subjects" JSONB,
    "first_publish_date" TEXT,
    "description" JSONB,
    "notes" JSONB,
    "revision" INTEGER,
    "latest_revision" INTEGER,
    "created" JSONB,
    "created_at" TIMESTAMPTZ(3),
    "last_modified" JSONB,
    "last_modified_at" TIMESTAMPTZ(3),

    CONSTRAINT "works_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "edition_authors" (
    "edition_id" INTEGER NOT NULL,
    "author_id" INTEGER NOT NULL,

    CONSTRAINT "edition_authors_pkey" PRIMARY KEY ("edition_id","author_id")
);

-- CreateTable
CREATE TABLE "work_authors" (
    "work_id" INTEGER NOT NULL,
    "author_id" INTEGER NOT NULL,
    "role" TEXT,
    "as" TEXT,

    CONSTRAINT "work_authors_pkey" PRIMARY KEY ("work_id","author_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "editions_key_key" ON "editions"("key");

-- CreateIndex
CREATE UNIQUE INDEX "authors_key_key" ON "authors"("key");

-- CreateIndex
CREATE UNIQUE INDEX "works_key_key" ON "works"("key");

-- CreateIndex
CREATE INDEX "edition_authors_author_id_idx" ON "edition_authors"("author_id");

-- CreateIndex
CREATE INDEX "work_authors_author_id_idx" ON "work_authors"("author_id");

-- AddForeignKey
ALTER TABLE "editions" ADD CONSTRAINT "editions_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "works"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edition_authors" ADD CONSTRAINT "edition_authors_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edition_authors" ADD CONSTRAINT "edition_authors_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "authors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_authors" ADD CONSTRAINT "work_authors_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "works"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_authors" ADD CONSTRAINT "work_authors_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "authors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
