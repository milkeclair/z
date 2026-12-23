export function collectArray<Value>(
	values: Iterable<Value> = [],
): readonly Value[] {
	return Array.from(values);
}
