import "dotenv/config";
import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { get_prisma_client } from "../src/core/prisma.ts";
import { failure } from "../src/core/result.ts";
import {
  run_import,
  type Document,
  type IngestionProps,
} from "../src/workers/base_ingestion_worker.ts";

const prisma_result = get_prisma_client();
assert.ok(prisma_result.result);
const prisma = prisma_result.value;

function props(source: string): IngestionProps {
  return {
    name: "Pagination test",
    source,
    worker: "pagination_test",
    api_url: "https://example.invalid",
    schedule_hours: 12,
    page_size: 2,
    max_records: 5,
  };
}

async function cleanup(source: string) {
  await prisma.ingestion_inbox_errors.deleteMany({
    where: { ingestion: { source } },
  });
  await prisma.ingestion_inbox.deleteMany({ where: { source } });
  await prisma.operation_fences.deleteMany({ where: { resource_key: source } });
  await prisma.$disconnect();
}

test("imports successive pages and respects the record limit", async () => {
  const source = `pagination_${randomUUID()}`;
  const calls: { offset: number; limit: number }[] = [];
  const processed: string[] = [];
  const records = ["a", "b", "c", "d", "e", "f"];

  try {
    const outcome = await run_import(
      async (offset, limit) => {
        calls.push({ offset, limit });
        return {
          result: true,
          value: records.slice(offset, offset + limit).map((key) => ({ key })),
        };
      },
      async (record: Document) => {
        processed.push(String(record.key));
        return { result: true, value: undefined };
      },
      props(source),
    );

    assert.equal(outcome.result, true);
    assert.deepEqual(calls, [
      { offset: 0, limit: 2 },
      { offset: 2, limit: 2 },
      { offset: 4, limit: 1 },
    ]);
    assert.deepEqual(processed, ["a", "b", "c", "d", "e"]);
    const run = await prisma.ingestion_inbox.findFirstOrThrow({
      where: { source },
    });
    assert.equal(run.state, "success");
    assert.equal(run.success_count, 5);
    assert.equal(run.failure_count, 0);
  } finally {
    await cleanup(source);
  }
});

test("records a page-fetch failure without counting it as a record failure", async () => {
  const source = `pagination_${randomUUID()}`;

  try {
    const outcome = await run_import(
      async (offset) => {
        if (offset === 0) {
          return { result: true, value: [{ key: "a" }, { key: "b" }] };
        }
        return failure(new Error("page unavailable"));
      },
      async () => ({ result: true, value: undefined }),
      props(source),
    );

    assert.equal(outcome.result, false);
    const run = await prisma.ingestion_inbox.findFirstOrThrow({
      where: { source },
      include: { errors: true },
    });
    assert.equal(run.state, "failure");
    assert.equal(run.success_count, 2);
    assert.equal(run.failure_count, 0);
    assert.equal(run.errors.length, 1);
    assert.equal(
      (run.errors[0]!.errors as { message: string }[])[0]?.message,
      "page unavailable",
    );
  } finally {
    await cleanup(source);
  }
});
