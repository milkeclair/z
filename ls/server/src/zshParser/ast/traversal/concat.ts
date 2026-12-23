import type { ChildCursor } from "./children";

export function concat(
	first: ChildCursor | null,
	rest: () => ChildCursor | null,
): ChildCursor | null {
	return first
		? { node: first.node, tail: () => concat(first.tail(), rest) }
		: rest();
}
