export type Result<T> =
  | { result: true; value: T }
  | { result: false; error: Error };

export function failure(error: unknown): Result<never> {
  return {
    result: false,
    error: error instanceof Error ? error : new Error(String(error)),
  };
}

export async function attempt<T>(
  operation: () => Promise<T>,
): Promise<Result<T>> {
  try {
    return { result: true, value: await operation() };
  } catch (error) {
    return failure(error);
  }
}
