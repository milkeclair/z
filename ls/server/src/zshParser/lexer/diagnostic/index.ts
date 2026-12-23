import type { QuoteKind, SourcePosition } from "../token";

type LexerDiagnosticKind = "unclosedQuote" | "unclosedHereDocument";

type DiagnosticRange = {
	readonly start: SourcePosition;
	readonly end: SourcePosition;
};

export type LexerDiagnostic = {
	readonly kind: LexerDiagnosticKind;
	readonly message: string;
	readonly sourceFile: string;
	readonly range: DiagnosticRange;
	readonly quoteKind?: QuoteKind;
};
