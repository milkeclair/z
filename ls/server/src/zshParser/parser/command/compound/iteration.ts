import type { ArithmeticExpansionNode, WordNode } from "../../../ast";
import type { ParserContext } from "../../context";
import type { NodeResult, ParseState } from "../../state";
import { currentToken } from "../../state/cursor";
import { addDiagnostic } from "../../state/diagnostic";
import { skipTrivia } from "../../state/trivia";
import { readWordNode } from "../../word/composite";
import { skipCommandTerm } from "../term";
import { endAt } from "./endAt";
import { headerAt } from "./headerAt";
import { readArithmeticHeader } from "./readArithmeticHeader";
import { readVariableHeader } from "./readVariableHeader";
import { isWordStart } from "./syntax";
import { takeKeyword } from "./takeKeyword";
import type { CompoundContents } from "./types";

export type LoopHeader = {
	readonly parserState: ParseState;
	readonly variables: readonly WordNode[];
	readonly words: readonly WordNode[] | null;
	readonly arithmetic: ArithmeticExpansionNode | null;
	readonly count: WordNode | null;
};

function readRepeatHeader(parserState: ParseState): LoopHeader {
	if (isWordStart(parserState)) {
		const count = readWordNode(parserState);

		return { ...headerAt(count.parserState), count: count.node };
	}

	return headerAt(
		addDiagnostic({
			parserState,
			kind: "unexpectedToken",
			message: "Expected repeat count",
			tokens: [currentToken(parserState)],
		}),
	);
}

const loopKinds = {
	for: "forCommand",
	select: "selectCommand",
	foreach: "foreachCommand",
} as const;

export function readIterationBody({
	parserState,
	context,
	syntax,
	closeWord,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly syntax: string;
	readonly closeWord: string;
}): NodeResult<CompoundContents> {
	const current = skipTrivia(parserState);
	const header = readHeader(current, syntax);
	const terms = skipCommandTerm(header.parserState);
	const ready =
		syntax === "foreach" ? terms : takeKeyword(terms, "do").parserState;
	const body = context.parseNestedList(ready, endAt(closeWord));

	if (syntax !== "for" && syntax !== "select" && syntax !== "foreach") {
		return {
			node: { kind: "repeatCommand", count: header.count, body: body.node },
			parserState: body.parserState,
		};
	}

	const kind = loopKinds[syntax];

	return {
		node: {
			kind,
			header: {
				variables: header.variables,
				words: header.words,
				arithmetic: header.arithmetic,
			},
			body: body.node,
		},
		parserState: body.parserState,
	};
}

function readHeader(current: ParseState, syntax: string) {
	if (
		currentToken(current).metadata.operatorKind === "arithmeticStart" &&
		syntax !== "repeat"
	) {
		return readArithmeticHeader(current);
	}
	return syntax === "repeat"
		? readRepeatHeader(current)
		: readVariableHeader(current, syntax);
}
