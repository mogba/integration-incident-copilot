import "dotenv/config";
import { createHash } from "node:crypto";
import { Prisma } from "../core/prisma.ts";
import { attempt, failure as failed, type Result } from "../core/result.ts";
import { Logger } from "../core/logger.ts";
import { schedule } from "../core/scheduler.ts";
import { StaleOperationError } from "../core/database.ts";
import {
  Arg,
  problem,
  run_import,
  type IngestionProps,
  type Document,
  type WriteGuard,
  type RecordedError,
  type Failure,
} from "./base_ingestion_worker.ts";

const ingestion_props: IngestionProps = {
  name: "Open Library",
  source: "open_library",
  worker: "import_open_library",
  api_url: "https://openlibrary.org",
  schedule_hours: 12,
  page_size: 10,
  max_records: 20,
};

function canonical_json(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical_json).join(",")}]`;
  }

  if (value !== null && typeof value === "object") {
    return `{${Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical_json(item)}`)
      .join(",")}}`;
  }

  return JSON.stringify(value);
}

function select_fields(source: Document, fields: readonly string[]): Document {
  return Object.fromEntries(
    fields
      .filter((field) => source[field] !== undefined && source[field] !== null)
      .map((field) => [field, source[field]]),
  );
}

function timestamp(value: unknown): Date | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("value" in value) ||
    typeof value.value !== "string"
  ) {
    return null;
  }

  const parsed = new Date(value.value);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function refs(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) =>
    item && typeof item === "object" && typeof item.key === "string"
      ? [item.key]
      : [],
  );
}

let next_request_at = 0;

async function request_json(url: string): Promise<Result<unknown>> {
  const delay = Math.max(0, next_request_at - Date.now());

  if (delay > 0) {
    await new Promise<void>((resolve) => setTimeout(resolve, delay));
  }

  next_request_at = Date.now() + 1000;

  const response = await attempt(() =>
    fetch(url, {
      headers: {
        "User-Agent": "IntegrationIncidentCopilot/0.1 (local learning project)",
      },
      signal: AbortSignal.timeout(15000),
    }),
  );

  if (!response.result) {
    return response;
  }

  if (!response.value.ok) {
    return failed(
      new Error(`${ingestion_props.name}: HTTP ${response.value.status}`),
    );
  }

  return attempt(() => response.value.json());
}

async function fetch_page(
  offset: number,
  limit: number,
): Promise<Result<Document[]>> {
  const query = new URLSearchParams({
    type: "/type/edition",
    sort: "key",
    limit: String(limit),
    offset: String(offset),
    "*": "",
  });

  const response = await request_json(
    `${ingestion_props.api_url}/query.json?${query}`,
  );

  if (!response.result) {
    return response;
  }

  if (!Array.isArray(response.value) || response.value.length > limit) {
    return failed(new Error("Invalid edition page returned by Open Library"));
  }

  if (
    response.value.some(
      (record) =>
        !record || typeof record !== "object" || Array.isArray(record),
    )
  ) {
    return failed(new Error("Invalid edition record returned by Open Library"));
  }

  return { result: true, value: response.value as Document[] };
}

async function fetch_document(
  key: string,
  type: "authors" | "works",
): Promise<Result<Document>> {
  const suffix = type === "authors" ? "A" : "W";

  if (!new RegExp(`^/${type}/OL[0-9]+${suffix}$`).test(key)) {
    return failed(new Error(`Invalid ${type} key: ${key}`));
  }

  const response = await request_json(`${ingestion_props.api_url}${key}.json`);

  if (!response.result) {
    return response;
  }

  const value = response.value;

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return failed(new Error(`Invalid response for ${key}`));
  }

  const record = value as Document;

  if (record.key !== key) {
    return failed(new Error(`Unexpected key in response for ${key}`));
  }

  return { result: true, value: record };
}

const edition_fields = [
  "subtitle",
  "type",
  "identifiers",
  "isbn_10",
  "isbn_13",
  "lccn",
  "ocaid",
  "oclc_numbers",
  "local_id",
  "covers",
  "links",
  "languages",
  "translated_from",
  "translation_of",
  "by_statement",
  "weight",
  "edition_name",
  "number_of_pages",
  "pagination",
  "physical_dimensions",
  "physical_format",
  "copyright_date",
  "publish_country",
  "publish_date",
  "publish_places",
  "publishers",
  "contributions",
  "dewey_decimal_class",
  "genres",
  "lc_classifications",
  "other_titles",
  "series",
  "source_records",
  "subjects",
  "work_titles",
  "table_of_contents",
  "description",
  "first_sentence",
  "notes",
  "classifications",
  "revision",
  "latest_revision",
  "created",
  "last_modified",
] as const;
const author_fields = [
  "type",
  "alternate_names",
  "bio",
  "birth_date",
  "death_date",
  "date",
  "entity_type",
  "fuller_name",
  "personal_name",
  "title",
  "photos",
  "links",
  "remote_ids",
  "revision",
  "latest_revision",
  "created",
  "last_modified",
] as const;
const work_fields = [
  "subtitle",
  "type",
  "covers",
  "links",
  "lc_classifications",
  "subjects",
  "first_publish_date",
  "description",
  "notes",
  "revision",
  "latest_revision",
  "created",
  "last_modified",
] as const;

async function save_author(key: string, write: WriteGuard) {
  const response = await fetch_document(key, "authors");
  if (!response.result) {
    return response;
  }
  const source = response.value;
  if (typeof source.name !== "string") {
    return failed(new Error(`Missing author name: ${key}`));
  }
  const data = {
    ...select_fields(source, author_fields),
    name: source.name,
    created_at: timestamp(source.created),
    last_modified_at: timestamp(source.last_modified),
  };
  return write((tx) =>
    attempt(() =>
      tx.authors.upsert({
        where: { key },
        create: { key, ...data } as Prisma.authorsCreateInput,
        update: data,
      }),
    ),
  );
}

async function save_work(
  key: string,
  errors: RecordedError[],
  write: WriteGuard,
) {
  const response = await fetch_document(key, "works");
  if (!response.result) {
    return response;
  }
  const source = response.value;
  if (typeof source.title !== "string") {
    return failed(new Error(`Missing work title: ${key}`));
  }
  const data = {
    ...select_fields(source, work_fields),
    title: source.title,
    created_at: timestamp(source.created),
    last_modified_at: timestamp(source.last_modified),
  };
  const work = await write((tx) =>
    attempt(() =>
      tx.works.upsert({
        where: { key },
        create: { key, ...data } as Prisma.worksCreateInput,
        update: data,
      }),
    ),
  );
  if (!work.result) {
    return work;
  }
  if (Array.isArray(source.authors)) {
    for (const entry of source.authors) {
      if (
        !entry ||
        typeof entry !== "object" ||
        !entry.author ||
        typeof entry.author.key !== "string"
      ) {
        errors.push({ message: `Invalid author reference in ${key}` });
        continue;
      }
      const author = await save_author(entry.author.key, write);
      if (!author.result) {
        if (author.error instanceof StaleOperationError) {
          return author;
        }
        errors.push(problem(author.error));
        continue;
      }
      const relation = {
        role: typeof entry.role === "string" ? entry.role : null,
        as: typeof entry.as === "string" ? entry.as : null,
      };
      const saved = await write((tx) =>
        attempt(() =>
          tx.work_authors.upsert({
            where: {
              work_id_author_id: {
                work_id: work.value.id,
                author_id: author.value.id,
              },
            },
            create: {
              work_id: work.value.id,
              author_id: author.value.id,
              ...relation,
            },
            update: relation,
          }),
        ),
      );
      if (!saved.result) {
        if (saved.error instanceof StaleOperationError) {
          return saved;
        }
        errors.push(problem(saved.error));
      }
    }
  }
  return work;
}

function edition_failure(
  key: string,
  source: Document | undefined,
  errors: RecordedError[],
): Failure {
  const record = source
    ? {
        id: key,
        content: source,
        content_hash: createHash("sha256")
          .update(canonical_json(source))
          .digest("hex"),
      }
    : { id: key };
  return { record: record as Prisma.InputJsonValue, errors };
}

async function import_edition(
  source: Document,
  write: WriteGuard,
): Promise<Result<Failure | undefined>> {
  const key = source.key;

  if (typeof key !== "string" || !/^\/books\/OL[0-9]+M$/.test(key)) {
    return {
      result: true,
      value: edition_failure(String(key ?? ""), source, [
        { message: "Invalid edition key in Open Library record" },
      ]),
    };
  }

  if (typeof source.title !== "string") {
    return {
      result: true,
      value: edition_failure(key, source, [
        { message: `Missing title: ${key}` },
      ]),
    };
  }
  const title_length = Array.from(source.title).length;
  if (title_length > 32) {
    return {
      result: true,
      value: edition_failure(key, source, [
        {
          message: `Field title has ${title_length} characters; the column limit is 32`,
        },
      ]),
    };
  }

  const data = {
    ...select_fields(source, edition_fields),
    title: source.title,
    created_at: timestamp(source.created),
    last_modified_at: timestamp(source.last_modified),
  };
  const edition = await write((tx) =>
    attempt(() =>
      tx.editions.upsert({
        where: { key },
        create: { key, ...data } as Prisma.editionsCreateInput,
        update: data,
      }),
    ),
  );
  if (!edition.result) {
    if (edition.error instanceof StaleOperationError) {
      return edition;
    }
    return {
      result: true,
      value: edition_failure(key, source, [problem(edition.error)]),
    };
  }

  const errors: RecordedError[] = [];
  const work_keys = refs(source.works);
  if (work_keys.length !== 1) {
    errors.push({
      message: `Expected one work reference for ${key}, found ${work_keys.length}`,
    });
  }
  if (work_keys.length === 1) {
    const work = await save_work(work_keys[0]!, errors, write);
    if (!work.result) {
      if (work.error instanceof StaleOperationError) {
        return work;
      }
      errors.push(problem(work.error));
    } else {
      const saved = await write((tx) =>
        attempt(() =>
          tx.editions.update({
            where: { id: edition.value.id },
            data: { work_id: work.value.id },
          }),
        ),
      );
      if (!saved.result) {
        if (saved.error instanceof StaleOperationError) {
          return saved;
        }
        errors.push(problem(saved.error));
      }
    }
  }
  for (const author_key of refs(source.authors)) {
    const author = await save_author(author_key, write);
    if (!author.result) {
      if (author.error instanceof StaleOperationError) {
        return author;
      }
      errors.push(problem(author.error));
      continue;
    }
    const saved = await write((tx) =>
      attempt(() =>
        tx.edition_authors.upsert({
          where: {
            edition_id_author_id: {
              edition_id: edition.value.id,
              author_id: author.value.id,
            },
          },
          create: { edition_id: edition.value.id, author_id: author.value.id },
          update: {},
        }),
      ),
    );
    if (!saved.result) {
      if (saved.error instanceof StaleOperationError) {
        return saved;
      }
      errors.push(problem(saved.error));
    }
  }
  return {
    result: true,
    value: errors.length ? edition_failure(key, source, errors) : undefined,
  };
}

function validate_arg(): boolean {
  const available_options = Object.values(Arg);
  const is_arg_not_available = !available_options.some((option) =>
    process.argv.includes(option),
  );

  if (is_arg_not_available) {
    Logger.error(
      ingestion_props.worker,
      `Use one of the following available options: ${available_options.join(", ")}`,
    );

    return false;
  }

  return true;
}

function get_env_vars():
  | { result: true; worker_timezone: string }
  | { result: false; worker_timezone: undefined } {
  const worker_timezone = process.env.WORKER_TIMEZONE;

  if (!worker_timezone) {
    Logger.error(ingestion_props.worker, "Define WORKER_TIMEZONE in .env file");

    return {
      result: false,
      worker_timezone: undefined,
    };
  }

  return {
    result: true,
    worker_timezone,
  };
}

async function main() {
  if (
    !Number.isSafeInteger(ingestion_props.page_size) ||
    ingestion_props.page_size < 1 ||
    ingestion_props.page_size > 1000 ||
    !Number.isSafeInteger(ingestion_props.max_records) ||
    ingestion_props.max_records < 1
  ) {
    Logger.error(ingestion_props.worker, "Invalid pagination configuration");
    process.exitCode = 1;
    return;
  }

  if (!validate_arg()) {
    process.exitCode = 1;
    return;
  }

  if (process.argv.includes(Arg.ONCE)) {
    const outcome = await run_import(
      fetch_page,
      import_edition,
      ingestion_props,
    );

    if (!outcome.result) {
      Logger.error(ingestion_props.worker, outcome.error.message);

      process.exitCode = 1;
    }

    return;
  }

  const { result, worker_timezone } = get_env_vars();

  if (!result) {
    process.exitCode = 1;
    return;
  }

  schedule(
    worker_timezone,
    ingestion_props.schedule_hours,
    ingestion_props.worker,
    ingestion_props.name,
    () => run_import(fetch_page, import_edition, ingestion_props),
  );
}

main().catch((error) => {
  Logger.error(ingestion_props.worker, error);

  process.exitCode = 1;
});
