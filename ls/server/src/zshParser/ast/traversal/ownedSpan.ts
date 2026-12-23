import type { PositionScore } from "./query";

export function ownedSpan({
	start,
	end,
	offset,
}: {
	readonly start: number;
	readonly end: number;
	readonly offset: number;
}): PositionScore | null {
	return start <= offset && offset < end ? { owned: true, start, end } : null;
}
