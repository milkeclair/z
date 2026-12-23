export function replaceItem<Value>({
	values,
	index,
	value,
}: {
	readonly values: readonly Value[];
	readonly index: number;
	readonly value: Value;
}): readonly Value[] {
	return values.with(index, value);
}
