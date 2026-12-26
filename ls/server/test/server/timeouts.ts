const RequestTimeoutMs = 5000;

async function withRequestTimeout<T>(promise: Promise<T>): Promise<T> {
  const deadline = Promise.withResolvers<never>();
  // タイマーが発火した位置ではなく、要求を開始したテストの呼び出し元を残す。
  const timeoutError = new Error('LSP request timed out');
  const timer = setTimeout(() => deadline.reject(timeoutError), RequestTimeoutMs);

  try {
    return await Promise.race([promise, deadline.promise]);
  } finally {
    clearTimeout(timer);
  }
}

export const LspTimeout = { test: 15000, request: withRequestTimeout };
