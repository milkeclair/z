import type { LexerDiagnostic } from "../../../diagnostic";
import type { QuoteKind, SourcePosition } from "../../../token";

export function unclosedQuoteDiagnostic({
	sourceFile,
	start,
	end,
	quote,
}: {
	readonly sourceFile: string;
	readonly start: SourcePosition;
	readonly end: SourcePosition;
	readonly quote: QuoteKind;
}): LexerDiagnostic {
	return {
		kind: "unclosedQuote",
		message: `Unclosed ${quote} quote.`,
		sourceFile,
		range: { start, end },
		quoteKind: quote,
	};
}
