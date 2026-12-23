import type { Token } from "../../lexer";
import type { CommentContext } from "../comment";
import type { ParserDiagnostic } from "../diagnostic";
import type { parseWithContext } from "../parse/parseWithContext";
import type { NestingState } from "./nesting";

export type ParseOptions = {
	readonly sourceFile?: string;
	readonly path?: string;
	readonly nesting?: NestingState;
};

export type ParseStateOptions = ParseOptions & {
	readonly comments?: CommentContext;
};

export type ParseState = {
	readonly control: {
		readonly nesting: NestingState;
		readonly stopped: boolean;
	};
	readonly comments: CommentContext;
	readonly input: {
		readonly parseSubstitution: typeof parseWithContext;
		readonly tokens: readonly Token[];
		readonly sourceFile: string;
		readonly eof: Token;
	};
	readonly index: number;
	readonly diagnostics: readonly ParserDiagnostic[];
};

export type NodeResult<Node> = {
	readonly node: Node;
	readonly parserState: ParseState;
};
