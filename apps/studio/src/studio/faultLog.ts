// M7 7.2: the only error metadata that may reach the console. React 19 logs the original error and
// its component stack by default; the root handlers below replace that with an approved line.
export function errorKind(error: unknown): string {
  return error instanceof Error && /^[A-Za-z]{1,40}$/.test(error.name)
    ? error.name
    : "UnknownError";
}

export function faultLogLine(area: string, error: unknown): string {
  return `[studio] lỗi hiển thị trong "${area}" (${errorKind(error)})`;
}

// Used by createRoot in main.tsx. Caught errors are logged by the boundary that caught them (it knows
// the area), so the root only reports what no boundary caught and React's recoverable errors.
export const rootErrorOptions = {
  onCaughtError: () => undefined,
  onUncaughtError: (error: unknown) => console.error(faultLogLine("LIVENTO", error)),
  onRecoverableError: (error: unknown) => console.error(faultLogLine("LIVENTO", error)),
};
