import type { Stack } from "./stack";

export function* stackValues<Value>(
	stack: Stack<Value> | null,
): Generator<Value> {
	const cursor = { current: stack };

	while (cursor.current) {
		yield cursor.current.value;
		cursor.current = cursor.current.next;
	}
}
