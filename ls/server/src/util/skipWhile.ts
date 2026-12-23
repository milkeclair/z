export function skipWhile<Value>(
	values: readonly Value[],
	skip: (value: Value) => boolean,
): readonly Value[] {
	const start = values.findIndex((value) => !skip(value));

	return start < 0 ? [] : values.slice(start);
}
