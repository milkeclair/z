import type { Token } from "../../../lexer";
import { nestedOperatorEnd } from "./nestedOperatorEnd";

/** コマンド名の後では、対応する閉じ括弧を持つ先頭の括弧をglobの単語として扱える。 */
export function startsParenthesizedWord(
	tokens: readonly Token[],
	index: number,
): boolean {
	return (
		tokens[index]?.metadata.operatorKind === "leftParen" &&
		nestedOperatorEnd({
			tokens,
			index,
			depth: 0,
			startOperatorKind: "leftParen",
			endOperatorKind: "rightParen",
		}) !== null
	);
}
