import type { Token } from "../../../lexer";
import { areAdjacentTokens } from "../../areAdjacentTokens";
import { delimitedTokenEnd } from "../../delimitedTokenEnd";
import type { ExpansionNodeKind } from "../expansionNode";
import { delimiterForOperator } from "./delimiterForOperator";

type ExpansionAfterWord = {
	readonly kind: ExpansionNodeKind;
	readonly tokens: readonly Token[];
	readonly endIndex: number;
};

function expansionForOperator(
	kind: Token["metadata"]["operatorKind"],
): ExpansionNodeKind | null {
	switch (kind) {
		case "leftBrace":
			return "parameterExpansion";
		case "leftParen":
			return "commandSubstitution";
		case "arithmeticStart":
			return "arithmeticExpansion";
		default:
			return null;
	}
}

export function readFollowingExpansion(
	tokens: readonly Token[],
	index: number,
): ExpansionAfterWord | null {
	const token = tokens[index];
	const next = tokens[index + 1];

	if (
		!token ||
		!next ||
		!token.value.endsWith("$") ||
		!areAdjacentTokens(token, next)
	) {
		return null;
	}

	const kind = expansionForOperator(next.metadata.operatorKind);

	if (!kind) {
		return null;
	}

	const endIndex = delimitedTokenEnd({
		tokens,
		index: index + 1,
		kind: delimiterForOperator(next.metadata.operatorKind),
	});

	return endIndex === null
		? null
		: { kind, tokens: tokens.slice(index + 1, endIndex + 1), endIndex };
}
