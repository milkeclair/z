const refreshDelayMs = 500;

type DiagnosticNotification = {
  readonly previousTimer: ReturnType<typeof setTimeout> | undefined;
  readonly notify: () => Promise<void>;
  readonly onDispatch: () => void;
  readonly warn: (message: string) => void;
};

export function scheduleDiagnosticsRefresh({
  previousTimer,
  notify,
  onDispatch,
  warn,
}: DiagnosticNotification): ReturnType<typeof setTimeout> {
  clearTimeout(previousTimer);

  return setTimeout(() => {
    onDispatch();
    void notify().catch((error: unknown) => {
      warn(`Diagnostic refresh failed: ${String(error)}`);
    });
  }, refreshDelayMs);
}
