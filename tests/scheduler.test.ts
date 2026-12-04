import { strict as assert } from "node:assert";
import { test } from "node:test";
import { schedule } from "../src/core/scheduler.ts";

test("an unexpected failure is reported and the next run is scheduled", async (context) => {
  const callbacks: (() => Promise<void>)[] = [];
  const previous_timezone = process.env.TZ;
  context.mock.method(
    globalThis,
    "setTimeout",
    (callback: () => Promise<void>) => {
      callbacks.push(callback);
      return {} as ReturnType<typeof setTimeout>;
    },
  );
  context.mock.method(globalThis, "clearTimeout", () => {});
  const error = context.mock.method(console, "error", () => {});
  const stop = schedule("America/Sao_Paulo", 12, "test", "test", async () => {
    throw new Error("unexpected failure");
  });
  try {
    assert.equal(callbacks.length, 1);
    await callbacks[0]!();
    assert.equal(error.mock.callCount(), 1);
    assert.match(
      String(error.mock.calls[0]!.arguments[0]),
      /unexpected failure/,
    );
    assert.equal(callbacks.length, 2);
  } finally {
    stop();
    if (previous_timezone === undefined) delete process.env.TZ;
    else process.env.TZ = previous_timezone;
  }
});

test("stopping during a run lets it finish without scheduling another", async (context) => {
  const callbacks: (() => Promise<void>)[] = [];
  const previous_timezone = process.env.TZ;
  context.mock.method(
    globalThis,
    "setTimeout",
    (callback: () => Promise<void>) => {
      callbacks.push(callback);
      return {} as ReturnType<typeof setTimeout>;
    },
  );
  context.mock.method(globalThis, "clearTimeout", () => {});
  let finish!: () => void;
  let completed = false;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const stop = schedule("America/Sao_Paulo", 12, "test", "test", async () => {
    await pending;
    completed = true;
    return { result: true, value: undefined };
  });
  try {
    const running = callbacks[0]!();
    stop();
    finish();
    await running;
    assert.equal(completed, true);
    assert.equal(callbacks.length, 1);
  } finally {
    stop();
    if (previous_timezone === undefined) delete process.env.TZ;
    else process.env.TZ = previous_timezone;
  }
});
