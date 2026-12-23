import type { ListNode, WordPartNode } from "../../../ast";
import type { SourceRange } from "../../../lexer";

export type WordContext = {
	readonly readBody?: (raw: string, range: SourceRange) => ListNode | null;
};

export type WordSegment = WordContext & {
	readonly expansions: {
		readonly literalEnds?: ReadonlyMap<number, number>;
		readonly processStarts?: ReadonlySet<number>;
	};
	readonly source: {
		readonly text: string;
		readonly range: SourceRange;
	};
	readonly bounds: { readonly start: number; readonly end: number };
};

export type WordPartState = WordSegment & {
	readonly scan: {
		readonly index: number;
		readonly literalStart: number;
		readonly quote: "none" | "single" | "double" | "dollarSingle";
		readonly parts: ReadonlyArray<WordPartNode>;
	};
};

export type ExpansionReadResult = {
	readonly node: WordPartNode;
	readonly nextIndex: number;
};
