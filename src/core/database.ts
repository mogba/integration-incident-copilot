import { Client } from "pg";
import { Prisma, get_prisma_client } from "./prisma.ts";
import { attempt, failure, type Result } from "./result.ts";
import { Logger } from "./logger.ts";

export class StaleOperationError extends Error {
  constructor() {
    super("Operation lock was lost or superseded");
  }
}

class TransactionFailure extends Error {
  cause: Error;

  constructor(cause: Error) {
    super(cause.message);
    this.cause = cause;
  }
}

export type OperationLock = {
  assert_active: () => Result<void>;
  write: <T>(
    operation: (tx: Prisma.TransactionClient) => Promise<Result<T>>,
  ) => Promise<Result<T>>;
};

export class DatabaseUtils {
  client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  static create_client(): Result<DatabaseUtils> {
    const database_url = process.env.DATABASE_URL;
    if (!database_url)
      return failure(new Error("Define DATABASE_URL in .env file"));
    try {
      return {
        result: true,
        value: new DatabaseUtils(
          new Client({ connectionString: database_url }),
        ),
      };
    } catch (error) {
      return failure(error);
    }
  }

  async acquire_lock(resource_key: string) {
    return attempt(() =>
      this.client.query<{ acquired: boolean }>(
        "SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS acquired",
        [resource_key],
      ),
    );
  }

  async release_lock(resource_key: string): Promise<Result<void>> {
    const result = await attempt(() =>
      this.client.query(
        "SELECT pg_advisory_unlock(hashtextextended($1, 0)) AS released",
        [resource_key],
      ),
    );
    if (!result.result) return result;
    if (!result.value.rows[0]?.released)
      return failure(new Error("Operation lock was not held"));
    return { result: true, value: undefined };
  }

  static async with_operation_lock<T>(
    resource_key: string,
    operation: (lock: OperationLock) => Promise<Result<T>>,
  ): Promise<Result<T>> {
    if (!resource_key.trim())
      return failure(new Error("A resource key is required"));
    const client_result = DatabaseUtils.create_client();
    if (!client_result.result) return client_result;
    const database = client_result.value;
    let active = true;
    let acquired = false;
    database.client.on("error", () => {
      active = false;
    });
    database.client.on("end", () => {
      active = false;
    });
    const assert_active = (): Result<void> =>
      active
        ? { result: true, value: undefined }
        : failure(new StaleOperationError());

    try {
      const connected = await attempt(() => database.client.connect());
      if (!connected.result) return connected;
      const named = await attempt(() =>
        database.client.query(
          "SELECT set_config('application_name', $1, false)",
          [`operation:${resource_key}`],
        ),
      );
      if (!named.result) return named;
      const lock = await database.acquire_lock(resource_key);
      if (!lock.result) return lock;
      acquired = lock.value.rows[0]?.acquired === true;
      if (!acquired)
        return failure(
          new Error(`An operation is already running for ${resource_key}`),
        );
      const claim = await attempt(() =>
        database.client.query<{ generation: string }>(
          `INSERT INTO operation_fences (resource_key, generation) VALUES ($1, 1)
         ON CONFLICT (resource_key) DO UPDATE SET generation = operation_fences.generation + 1
         RETURNING generation`,
          [resource_key],
        ),
      );
      if (!claim.result) return claim;
      const generation = BigInt(claim.value.rows[0]!.generation);
      const write: OperationLock["write"] = async (action) => {
        const current = assert_active();
        if (!current.result) return current;
        const prisma = get_prisma_client();
        if (!prisma.result) return prisma;
        const transaction = await attempt(() =>
          prisma.value.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<{ generation: bigint }[]>`
            SELECT generation FROM operation_fences WHERE resource_key = ${resource_key} FOR UPDATE
          `;
            if (!active || rows[0]?.generation !== generation)
              throw new StaleOperationError();
            const outcome = await action(tx);
            if (!outcome.result) throw new TransactionFailure(outcome.error);
            if (!active) throw new StaleOperationError();
            return outcome.value;
          }),
        );
        if (
          !transaction.result &&
          transaction.error instanceof TransactionFailure
        )
          return failure(transaction.error.cause);
        return transaction;
      };
      const outcome = await attempt(() => operation({ write, assert_active }));
      return outcome.result ? outcome.value : outcome;
    } catch (error) {
      return failure(error);
    } finally {
      active = false;
      if (acquired) {
        const released = await database.release_lock(resource_key);
        if (!released.result) Logger.error("database", released.error.message);
      }
      const closed = await attempt(() => database.client.end());
      if (!closed.result) Logger.error("database", closed.error.message);
    }
  }
}
