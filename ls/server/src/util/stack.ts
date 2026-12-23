export type Stack<Value> = {
	readonly value: Value;
	readonly next: Stack<Value> | null;
};

export function pushStack<Value>(
	value: Value,
	next: Stack<Value> | null = null,
): Stack<Value> {
	return { value, next };
}

export function* stackValues<Value>(
	stack: Stack<Value> | null,
): Generator<Value> {
	const cursor = { current: stack };

	while (cursor.current) {
		yield cursor.current.value;
		cursor.current = cursor.current.next;
	}
}
