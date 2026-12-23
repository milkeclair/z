export function appendItems<Value>(
	values: readonly Value[],
	...added: readonly Value[]
): readonly Value[] {
	return [...values, ...added];
}
