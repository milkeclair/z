import type { CommentNode } from "../../ast";
import type { Token } from "../../lexer";
import { type CommentContext, mergeComments } from "./index";

export function createCommentContext(
	tokens: readonly Token[],
	previous?: CommentContext,
): CommentContext {
	const base: CommentContext = previous ?? {
		comments: [],
		byOffset: new Map(),
	};

	return mergeComments(
		base,
		tokens.filter((token) => token.kind === "comment").map(createCommentNode),
	);
}

function createCommentNode(token: Pick<Token, "range" | "value">): CommentNode {
	return { kind: "comment", range: token.range, text: token.value };
}
