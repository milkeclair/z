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

type HeredocInfo = {
	readonly operatorOffset: number;
	readonly delimiter: string;
	readonly quoted: boolean;
	readonly stripTabs: boolean;
	readonly closed: boolean;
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
		readonly hereDoc?: HeredocInfo;
	};
};

export type TokenizeOptions = {
	readonly sourceFile?: string;
};

type TokenInput = Omit<Token, "metadata"> & {
	readonly metadata?: Partial<Token["metadata"]>;
};

// 無引用のトークンごとに同じオブジェクトを作ると、ファイル数に比例して保持ヒープが増える。
const unquoted = Object.freeze({ quoted: false, quoteKind: "none" } as const);

function tokenMetadata(metadata: TokenInput["metadata"]): Token["metadata"] {
	if (!metadata) {
		return unquoted;
	}

	if (metadata.operatorKind || metadata.hereDoc) {
		return { ...unquoted, ...metadata };
	}

	return metadata.quoted ||
		(metadata.quoteKind && metadata.quoteKind !== "none")
		? { ...unquoted, ...metadata }
		: unquoted;
}

export function createToken({
	kind,
	value,
	sourceFile,
	range,
	metadata,
}: TokenInput): Token {
	return { kind, value, sourceFile, range, metadata: tokenMetadata(metadata) };
}
