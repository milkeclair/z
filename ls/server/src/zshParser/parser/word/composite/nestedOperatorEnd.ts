import type { Token } from "../../../lexer";
import type { DelimiterKind } from "../../../lexer/delimiter";
import { delimitedTokenEnd } from "./delimitedTokenEnd";
import { delimiterForOperator } from "./delimiterForOperator";

export function nestedOperatorEnd({
	tokens,
	index,
	startOperatorKind,
	lexicalKind,
}: {
	readonly tokens: readonly Token[];
	readonly index: number;
	readonly depth: number;
	readonly lexicalKind?: DelimiterKind;
	readonly startOperatorKind: NonNullable<Token["metadata"]["operatorKind"]>;
	readonly endOperatorKind: NonNullable<Token["metadata"]["operatorKind"]>;
}): number | null {
	return delimitedTokenEnd({
		tokens,
		index,
		kind: lexicalKind ?? delimiterForOperator(startOperatorKind),
	});
}
