import type { Token } from "../../../lexer";
import { areAdjacentTokens } from "../../areAdjacentTokens";

export function startsProcessSubstitution(
	tokens: readonly Token[],
	index: number,
): boolean {
	const token = tokens[index];
	const next = tokens[index + 1];

	return Boolean(
		token &&
			["<", ">", "="].includes(token.value) &&
			next?.metadata.operatorKind === "leftParen" &&
			areAdjacentTokens(token, next),
	);
}
