export function makeMap<Key, Value>(
	entries?: Iterable<readonly [Key, Value]>,
): ReadonlyMap<Key, Value> {
	return new Map(entries);
}
