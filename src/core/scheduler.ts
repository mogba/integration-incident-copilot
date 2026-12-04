import { attempt, type Result } from "./result.ts";
import { Logger } from "./logger.ts";

export function schedule(
  worker_timezone: string,
  hour: number,
  context: string,
  name: string,
  callback: () => Promise<Result<void>>,
): () => void {
  process.env.TZ = worker_timezone;

  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;

  const stop = () => {
    stopped = true;
    clearTimeout(timer);

    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  };

  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  const schedule_next = () => {
    if (stopped) {
      return;
    }

    const now = new Date();
    const next = new Date(now);
    next.setHours(hour, 0, 0, 0);

    if (next <= now) {
      next.setDate(next.getDate() + 1);
    }

    Logger.log(
      context,
      `Next ${name} import: ${next.toISOString()} (${worker_timezone})`,
    );

    timer = setTimeout(async () => {
      const execution = await attempt(callback);

      if (!execution.result) {
        Logger.error(context, execution.error.message);
      } else if (!execution.value.result) {
        Logger.error(context, execution.value.error.message);
      }

      schedule_next();
    }, next.getTime() - now.getTime());
  };

  schedule_next();

  return stop;
}
