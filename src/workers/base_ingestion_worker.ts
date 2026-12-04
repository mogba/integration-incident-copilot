import type { DefaultArgs } from "@prisma/client/runtime/client";
import { disconnect_prisma_client, type Prisma } from "../core/prisma.ts";
import { attempt, type Result } from "../core/result.ts";
import type { ingestion_state } from "../generated/prisma/enums.ts";
import {
  DatabaseUtils,
  StaleOperationError,
  type OperationLock,
} from "../core/database.ts";
import { Logger } from "../core/logger.ts";

export const Arg = {
  ONCE: "--once",
  SCHEDULE: "--schedule",
} as const;

export type IngestionProps = {
  name: string;
  source: string;
  worker: string;
  api_url: string;
  schedule_hours: number;
  page_size: number;
  max_records: number;
};

export type WriteGuard = <T>(
  operation: (tx: Prisma.TransactionClient) => Promise<Result<T>>,
) => Promise<Result<T>>;

export type Document = Record<string, unknown>;
export type RecordedError = { message: string; stack_trace?: string };
export type Failure = {
  record?: Prisma.InputJsonValue;
  errors: RecordedError[];
};

export function problem(error: unknown): RecordedError {
  return error instanceof Error
    ? {
        message: error.message,
        ...(error.stack ? { stack_trace: error.stack } : {}),
      }
    : { message: String(error) };
}

async function set_stalled_ingestion_inbox_failure(
  tx: Prisma.TransactionClient,
  source: string,
) {
  // TODO: Implement customizable processing timeout
  await tx.ingestion_inbox.updateMany({
    where: { state: "processing", source },
    data: { state: "failure", date_end: new Date() },
  });
}

function add_to_ingestion_inbox(
  tx: Prisma.TransactionClient,
  source: string,
  source_link: string,
): Prisma.Prisma__ingestion_inboxClient<
  {
    id: number;
    state: ingestion_state;
    source: string;
    date_start: Date;
    date_end: Date | null;
    source_link: string | null;
    success_count: number;
    failure_count: number;
  },
  never,
  DefaultArgs,
  {
    omit: Prisma.GlobalOmitConfig | undefined;
  }
> {
  return tx.ingestion_inbox.create({
    data: {
      source,
      source_link,
    },
  });
}

async function add_to_ingestion_inbox_errors(
  tx: Prisma.TransactionClient,
  failures: Failure[],
  ingestion_id: number,
) {
  for (const item of failures) {
    await tx.ingestion_inbox_errors.create({
      data: {
        ingestion_id,
        ...(item.record ? { record: item.record } : {}),
        errors: item.errors as Prisma.InputJsonValue,
      },
    });
  }
}

async function set_ingestion_inbox_end(
  tx: Prisma.TransactionClient,
  failures: Failure[],
  success_count: number,
  ingestion_id: number,
) {
  const state = failures.length
    ? success_count
      ? "success_partial"
      : "failure"
    : "success";

  await tx.ingestion_inbox.update({
    where: { id: ingestion_id },
    data: {
      date_end: new Date(),
      state,
      success_count,
      failure_count: failures.length,
    },
  });
}

async function add_to_ingestion_inbox_errors_total_failure(
  tx: Prisma.TransactionClient,
  ingestion_id: number,
  error: Error,
) {
  await tx.ingestion_inbox_errors.create({
    data: {
      ingestion_id,
      errors: [problem(error)] as Prisma.InputJsonValue,
    },
  });
}

async function set_ingestion_inbox_end_failure(
  tx: Prisma.TransactionClient,
  ingestion_id: number,
) {
  await tx.ingestion_inbox.update({
    where: { id: ingestion_id },
    data: { state: "failure", date_end: new Date() },
  });
}

async function process_pages(
  lock: OperationLock,
  fetch_page: (offset: number, limit: number) => Promise<Result<Document[]>>,
  operate_import: (
    record: Document,
    write: WriteGuard,
  ) => Promise<Result<Failure | undefined>>,
  ingestion_props: IngestionProps,
): Promise<
  Result<{
    failures: Failure[];
    success_count: number;
    page_error: Error | undefined;
  }>
> {
  const failures: Failure[] = [];
  let success_count = 0;

  let offset = 0;
  let page_error: Error | undefined;

  while (offset < ingestion_props.max_records) {
    const active = lock.assert_active();

    if (!active.result) {
      return active;
    }

    const limit = Math.min(
      ingestion_props.page_size,
      ingestion_props.max_records - offset,
    );
    const page = await fetch_page(offset, limit);

    if (!page.result) {
      page_error = page.error;
      break;
    }

    if (page.value.length === 0) {
      break;
    }

    for (const record of page.value) {
      const active_record = lock.assert_active();

      if (!active_record.result) {
        return active_record;
      }

      const imported = await operate_import(record, lock.write);

      if (!imported.result) {
        return imported;
      }

      if (imported.value) {
        failures.push(imported.value);
      } else {
        success_count++;
      }
    }

    offset += page.value.length;

    if (page.value.length < limit) {
      break;
    }
  }

  return { result: true, value: { failures, success_count, page_error } };
}

async function orchestrate_import(
  lock: OperationLock,
  fetch_page: (offset: number, limit: number) => Promise<Result<Document[]>>,
  operate_import: (
    record: Document,
    write: WriteGuard,
  ) => Promise<Result<Failure | undefined>>,
  ingestion_props: IngestionProps,
): Promise<Result<undefined>> {
  const run = await lock.write((tx) =>
    attempt(async () => {
      await set_stalled_ingestion_inbox_failure(tx, ingestion_props.source);
      return add_to_ingestion_inbox(
        tx,
        ingestion_props.source,
        ingestion_props.api_url,
      );
    }),
  );

  if (!run.result) {
    return run;
  }

  const processed = await process_pages(
    lock,
    fetch_page,
    operate_import,
    ingestion_props,
  );

  if (!processed.result) {
    return processed;
  }

  const { failures, success_count, page_error } = processed.value;

  const active = lock.assert_active();

  if (!active.result) {
    return active;
  }

  const finalized = await lock.write((tx) =>
    attempt(async () => {
      await add_to_ingestion_inbox_errors(tx, failures, run.value.id);

      if (page_error) {
        await add_to_ingestion_inbox_errors_total_failure(
          tx,
          run.value.id,
          page_error,
        );
        await tx.ingestion_inbox.update({
          where: { id: run.value.id },
          data: {
            state: "failure",
            date_end: new Date(),
            success_count,
            failure_count: failures.length,
          },
        });
        return;
      }

      await set_ingestion_inbox_end(tx, failures, success_count, run.value.id);
    }),
  );

  if (!finalized.result) {
    if (!(finalized.error instanceof StaleOperationError)) {
      const marked_failed = await lock.write((tx) =>
        attempt(async () => {
          await add_to_ingestion_inbox_errors_total_failure(
            tx,
            run.value.id,
            finalized.error,
          );

          await set_ingestion_inbox_end_failure(tx, run.value.id);
        }),
      );

      if (!marked_failed.result) {
        Logger.error(
          ingestion_props.worker,
          `Failed to record run failure: ${marked_failed.error.message}`,
        );
      }
    }

    return finalized;
  }

  Logger.log(
    ingestion_props.worker,
    `Import ${run.value.id}: ${success_count} succeeded, ${failures.length} failed`,
  );

  if (page_error) {
    return { result: false, error: page_error };
  }

  return { result: true, value: undefined };
}

export async function run_import(
  fetch_page: (offset: number, limit: number) => Promise<Result<Document[]>>,
  operate_import: (
    record: Document,
    write: WriteGuard,
  ) => Promise<Result<Failure | undefined>>,
  ingestion_props: IngestionProps,
): Promise<Result<void>> {
  const outcome = await attempt(() =>
    DatabaseUtils.with_operation_lock(
      ingestion_props.source,
      (lock: OperationLock) =>
        orchestrate_import(lock, fetch_page, operate_import, ingestion_props),
    ),
  );

  const disconnected = await disconnect_prisma_client();

  if (!outcome.result) {
    if (!disconnected.result) {
      Logger.error(ingestion_props.worker, disconnected.error.message);
    }

    return outcome;
  }

  if (!outcome.value.result) {
    if (!disconnected.result) {
      Logger.error(ingestion_props.worker, disconnected.error.message);
    }

    return outcome.value;
  }

  if (!disconnected.result) {
    return disconnected;
  }

  return outcome.value;
}
