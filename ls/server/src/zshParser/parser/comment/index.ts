import type { CommentNode } from "../../ast";

export type CommentContext = {
	readonly comments: readonly CommentNode[];
	readonly byOffset: ReadonlyMap<number, CommentNode>;
};

export function mergeComments(
	previous: CommentContext,
	comments: readonly CommentNode[],
): CommentContext {
	const additions = comments.filter(
		(comment) => !previous.byOffset.has(comment.range.start.offset),
	);

	if (additions.length === 0) {
		return previous;
	}

	const entries = additions.map((comment): readonly [number, CommentNode] => [
		comment.range.start.offset,
		comment,
	]);
	const byOffset = new Map([...previous.byOffset, ...entries]);

	return {
		comments: [...byOffset.values()].toSorted(
			(left, right) => left.range.start.offset - right.range.start.offset,
		),
		byOffset,
	};
}
