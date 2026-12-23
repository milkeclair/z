import type { RedirectNode } from "..";
import { ownedSpan } from "./ownedSpan";
import type { PositionScore } from "./query";

export function redirectPositionScore({
	node,
	offset,
	fallback,
}: {
	readonly node: RedirectNode;
	readonly offset: number;
	readonly fallback: PositionScore;
}): PositionScore {
	const headerEnd =
		node.target?.range.end.offset ??
		node.range.start.offset + node.operator.length;

	return (
		ownedSpan({ start: node.range.start.offset, end: headerEnd, offset }) ??
		(node.hereDocument
			? ownedSpan({
					start: node.hereDocument.range.start.offset,
					end:
						node.hereDocument.close?.end.offset ??
						node.hereDocument.range.end.offset,
					offset,
				})
			: null) ??
		fallback
	);
}
