const REQUEST_TIMEOUT_MS = 5000;

export async function withRequestTimeout<T>(promise: Promise<T>): Promise<T> {
	const deadline = Promise.withResolvers<never>();
	const timer = setTimeout(
		() => deadline.reject(new Error("LSP request timed out")),
		REQUEST_TIMEOUT_MS,
	);

	try {
		return await Promise.race([promise, deadline.promise]);
	} finally {
		clearTimeout(timer);
	}
}
