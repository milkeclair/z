export function numberRange({
	start,
	end,
	step = 1,
}: {
	readonly start: number;
	readonly end: number;
	readonly step?: number;
}): IteratorObject<number, undefined, unknown> {
	return Iterator.from({
		next(): IteratorResult<number, undefined> {
			if (step > 0 ? start >= end : start <= end) {
				return { done: true, value: undefined };
			}

			const value = start;
			start += step;

			return { done: false, value };
		},
	});
}
