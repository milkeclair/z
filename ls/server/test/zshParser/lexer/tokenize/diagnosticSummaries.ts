import type { TokenizeOptions } from "../../../../src/zshParser/lexer";
import { tokenize } from "./tokenize";

export function diagnosticSummaries(input: string, options?: TokenizeOptions) {
	return tokenize(input, options).diagnostics.map((diagnostic) => ({
		kind: diagnostic.kind,
		message: diagnostic.message,
		range: diagnostic.range,
		quoteKind: diagnostic.quoteKind ?? null,
		sourceFile: diagnostic.sourceFile,
	}));
}
