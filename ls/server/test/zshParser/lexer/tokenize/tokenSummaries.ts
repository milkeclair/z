import type { TokenizeOptions } from "../../../../src/zshParser/lexer";
import { tokenize } from "./tokenize";

export function tokenSummaries(input: string, options?: TokenizeOptions) {
	return tokenize(input, options).tokens.map((token) => ({
		kind: token.kind,
		value: token.value,
		range: token.range,
		metadata: {
			quoted: token.metadata.quoted,
			quoteKind: token.metadata.quoteKind,
			operatorKind: token.metadata.operatorKind ?? null,
		},
		sourceFile: token.sourceFile,
	}));
}
