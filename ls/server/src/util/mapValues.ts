export function mapValues<Key, Value, NewValue>(
	map: ReadonlyMap<Key, Value>,
	transform: (value: Value) => NewValue,
): readonly (readonly [Key, NewValue])[] {
	return [...map].map(([key, value]) => [key, transform(value)] as const);
}
