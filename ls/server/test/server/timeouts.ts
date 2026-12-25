const RequestTimeoutMs = 5000;

async function withRequestTimeout<T>(promise: Promise<T>): Promise<T> {
  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(
    () => deadline.reject(new Error('LSP request timed out')),
    RequestTimeoutMs,
  );

  try {
    return await Promise.race([promise, deadline.promise]);
  } finally {
    clearTimeout(timer);
  }
}

export const LspTimeout = { test: 15000, request: withRequestTimeout };
