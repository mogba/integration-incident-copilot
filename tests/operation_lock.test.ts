import "dotenv/config";
import { randomUUID } from "node:crypto";
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { get_prisma_client } from "../src/core/prisma.ts";
const prisma = get_prisma_client();
assert.ok(prisma.result);
const PrismaClient = prisma.value;
import { DatabaseUtils, StaleOperationError } from "../src/core/database.ts";
import { attempt, failure } from "../src/core/result.ts";

test("the lock rejects overlap and fences a disconnected owner", async () => {
  const source = `test_${randomUUID()}`;
  let resume!: () => void;
  let started!: () => void;
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  const proceed = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const first = DatabaseUtils.with_operation_lock(source, async ({ write }) => {
    const saved = await write((tx) =>
      attempt(() =>
        tx.ingestion_inbox.create({ data: { source, source_link: "first" } }),
      ),
    );
    if (!saved.result) return saved;
    started();
    await proceed;
    return write((tx) =>
      attempt(() =>
        tx.ingestion_inbox.create({ data: { source, source_link: "stale" } }),
      ),
    );
  });
  try {
    await ready;
    const overlap = await DatabaseUtils.with_operation_lock(
      source,
      async () => ({ result: true, value: undefined }),
    );
    assert.equal(overlap.result, false);
    if (!overlap.result) assert.match(overlap.error.message, /already running/);
    const sessions = await PrismaClient.$queryRaw<{ pid: number }[]>`
      SELECT pid FROM pg_stat_activity WHERE application_name = ${`operation:${source}`}
    `;
    assert.equal(sessions.length, 1);
    await PrismaClient.$queryRaw`SELECT pg_terminate_backend(${sessions[0]!.pid})`;
    const second = await DatabaseUtils.with_operation_lock(
      source,
      async ({ write }) => {
        const saved = await write((tx) =>
          attempt(() =>
            tx.ingestion_inbox.create({
              data: { source, source_link: "second" },
            }),
          ),
        );
        resume();
        const old = await first;
        assert.equal(old.result, false);
        if (!old.result) assert.ok(old.error instanceof StaleOperationError);
        return saved;
      },
    );
    assert.equal(second.result, true);
    const rows = await PrismaClient.ingestion_inbox.findMany({
      where: { source },
      orderBy: { id: "asc" },
    });
    assert.deepEqual(
      rows.map((row) => row.source_link),
      ["first", "second"],
    );
  } finally {
    resume();
    await first;
    await PrismaClient.ingestion_inbox.deleteMany({ where: { source } });
    await PrismaClient.operation_fences.deleteMany({
      where: { resource_key: source },
    });
    await PrismaClient.$disconnect();
  }
});

test("failed results roll back transactions", async () => {
  const source = `test_${randomUUID()}`;
  try {
    const result = await DatabaseUtils.with_operation_lock(
      source,
      async ({ write }) => {
        return write(async (tx) => {
          await tx.ingestion_inbox.create({ data: { source } });
          return failure(new Error("expected failure"));
        });
      },
    );
    assert.equal(result.result, false);
    if (!result.result) assert.equal(result.error.message, "expected failure");
    assert.equal(
      await PrismaClient.ingestion_inbox.count({ where: { source } }),
      0,
    );
  } finally {
    await PrismaClient.ingestion_inbox.deleteMany({ where: { source } });
    await PrismaClient.operation_fences.deleteMany({
      where: { resource_key: source },
    });
    await PrismaClient.$disconnect();
  }
});

test("a takeover waits for an in-flight write and rolls it back after lock loss", async () => {
  const source = `test_${randomUUID()}`;
  let started!: () => void;
  let finish!: () => void;
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  const proceed = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const first = DatabaseUtils.with_operation_lock(source, async ({ write }) =>
    write(async (tx) => {
      await tx.ingestion_inbox.create({
        data: { source, source_link: "stale" },
      });
      started();
      await proceed;
      return { result: true, value: undefined };
    }),
  );
  let second: Promise<unknown> | undefined;
  try {
    await ready;
    const sessions = await PrismaClient.$queryRaw<{ pid: number }[]>`
      SELECT pid FROM pg_stat_activity WHERE application_name = ${`operation:${source}`}
    `;
    assert.equal(sessions.length, 1);
    await PrismaClient.$queryRaw`SELECT pg_terminate_backend(${sessions[0]!.pid})`;
    second = DatabaseUtils.with_operation_lock(source, async ({ write }) =>
      write((tx) =>
        attempt(() =>
          tx.ingestion_inbox.create({
            data: { source, source_link: "second" },
          }),
        ),
      ),
    );
    const outcome = await Promise.race([
      second.then(() => "finished"),
      new Promise<string>((resolve) =>
        setTimeout(() => resolve("waiting"), 100),
      ),
    ]);
    assert.equal(outcome, "waiting");
    finish();
    const old = await first;
    assert.equal(old.result, false);
    if (!old.result) assert.ok(old.error instanceof StaleOperationError);
    const next = await second;
    assert.equal((next as { result: boolean }).result, true);
    const rows = await PrismaClient.ingestion_inbox.findMany({
      where: { source },
    });
    assert.deepEqual(
      rows.map((row) => row.source_link),
      ["second"],
    );
  } finally {
    finish();
    await first;
    await second;
    await PrismaClient.ingestion_inbox.deleteMany({ where: { source } });
    await PrismaClient.operation_fences.deleteMany({
      where: { resource_key: source },
    });
    await PrismaClient.$disconnect();
  }
});

test("different operation keys can run concurrently", async () => {
  const first_key = `test_${randomUUID()}`;
  const second_key = `test_${randomUUID()}`;
  try {
    const result = await DatabaseUtils.with_operation_lock(
      first_key,
      async () =>
        DatabaseUtils.with_operation_lock(second_key, async ({ write }) =>
          write((tx) =>
            attempt(() =>
              tx.ingestion_inbox.create({ data: { source: second_key } }),
            ),
          ),
        ),
    );
    assert.equal(result.result, true);
    assert.equal(
      await PrismaClient.ingestion_inbox.count({
        where: { source: second_key },
      }),
      1,
    );
  } finally {
    await PrismaClient.ingestion_inbox.deleteMany({
      where: { source: second_key },
    });
    await PrismaClient.operation_fences.deleteMany({
      where: { resource_key: { in: [first_key, second_key] } },
    });
    await PrismaClient.$disconnect();
  }
});
