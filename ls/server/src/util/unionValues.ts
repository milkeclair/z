export function unionValues<Value>(
	set: ReadonlySet<Value>,
	values: Iterable<Value>,
): ReadonlySet<Value> {
	return new Set([...set, ...values]);
}
