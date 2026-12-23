export function makeSet<Value>(values?: Iterable<Value>): ReadonlySet<Value> {
	return new Set(values);
}
