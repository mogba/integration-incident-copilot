function log(context: string, message: string) {
  console.log(`[${context}] ${message}`);
}

function build_error_message(
  context: string,
  message: string,
  stack_trace?: string,
) {
  return `[${context}] ${message}${stack_trace ? ` ${stack_trace}` : ""}`;
}

function error(context: string, message: string, stack_trace?: string) {
  console.error(build_error_message(context, message, stack_trace));
}

const Logger = { log, error };

export { Logger };
