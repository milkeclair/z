const rescanIntervalMs = 60_000;

export function startPeriodicRescan(
  refresh: () => void,
  onError: (error: unknown) => void,
): () => void {
  const timer = setInterval(() => {
    try {
      refresh();
    } catch (error: unknown) {
      onError(error);
    }
  }, rescanIntervalMs);
  timer.unref();

  return () => clearInterval(timer);
}
