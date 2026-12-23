import type { CommandSubstitutionNode, ProcessSubstitutionNode } from "..";
import { ownedSpan } from "./ownedSpan";
import type { PositionScore } from "./query";

export function substitutionPositionScore({
	node,
	offset,
	fallback,
}: {
	readonly node: CommandSubstitutionNode | ProcessSubstitutionNode;
	readonly offset: number;
	readonly fallback: PositionScore;
}): PositionScore {
	const backtick = node.raw[0] === "`";
	const opening = ownedSpan({
		start: node.range.start.offset,
		end: node.range.start.offset + (backtick ? 1 : 2),
		offset,
	});
	const closed = node.raw.endsWith(backtick ? "`" : ")");

	return (
		opening ??
		(closed
			? ownedSpan({
					start: node.range.end.offset - 1,
					end: node.range.end.offset,
					offset,
				})
			: null) ??
		fallback
	);
}
