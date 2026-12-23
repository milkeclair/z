import type { EofNode } from "../../ast";
import type { Token } from "../../lexer";

export function createEofNode(token: Pick<Token, "range">): EofNode {
	return {
		kind: "eof",
		range: token.range,
	};
}
