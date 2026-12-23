type TokenKind =
	| "word"
	| "hereDocBody"
	| "hereDocEnd"
	| "operator"
	| "comment"
	| "whitespace"
	| "newline"
	| "continuation"
	| "eof";

export type OperatorKind =
	| "leftParen"
	| "rightParen"
	| "leftBrace"
	| "rightBrace"
	| "semicolon"
	| "doubleSemicolon"
	| "caseFallthrough"
	| "caseContinue"
	| "andIf"
	| "orIf"
	| "pipe"
	| "pipeErr"
	| "background"
	| "backgroundPipe"
	| "backgroundBang"
	| "redirect"
	| "conditionStart"
	| "conditionEnd"
	| "arithmeticStart"
	| "arithmeticEnd";

export type QuoteKind =
	| "none"
	| "single"
	| "double"
	| "dollarSingle"
	| "backtick"
	| "backslash"
	| "mixed";

export type SourcePosition = {
	readonly offset: number;
	readonly line: number;
	readonly character: number;
};

export type SourceRange = {
	readonly start: SourcePosition;
	readonly end: SourcePosition;
};

export type Token = {
	readonly kind: TokenKind;
	readonly value: string;
	readonly sourceFile: string;
	readonly range: SourceRange;
	readonly metadata: {
		readonly quoted: boolean;
		readonly quoteKind: QuoteKind;
		readonly operatorKind?: OperatorKind;
		readonly hereDoc?: {
			readonly operatorOffset: number;
			readonly delimiter: string;
			readonly quoted: boolean;
			readonly stripTabs: boolean;
			readonly closed: boolean;
		};
	};
};

export type TokenizeOptions = {
	readonly sourceFile?: string;
};

type TokenInput = Omit<Token, "metadata"> & {
	readonly metadata?: Partial<Token["metadata"]>;
};

export function createToken({ metadata, ...token }: TokenInput): Token {
	return {
		...token,
		metadata: { quoted: false, quoteKind: "none", ...metadata },
	};
}

export function quoteKind(current: QuoteKind, next: QuoteKind): QuoteKind {
	if (current === "none") {
		return next;
	} else if (current === next) {
		return current;
	} else {
		return "mixed";
	}
}
