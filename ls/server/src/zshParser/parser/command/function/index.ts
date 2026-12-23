import type {
	CommandNode,
	FunctionBodyNode,
	FunctionDefinitionNode,
	UnknownNode,
} from "../../../ast";
import type { Token } from "../../../lexer";
import { enclosingRange } from "../../enclosingRange";
import { rangeFromTokens } from "../../rangeFromTokens";
import { readTrailingRedirects } from "../../redirect/readTrailingRedirects";
import type { NodeResult, ParseState } from "../../state";
import { currentToken } from "../../state/cursor";
import { addDiagnostic } from "../../state/diagnostic";
import { tokenSlice } from "../../state/tokenSlice";
import { skipTrivia } from "../../state/trivia";
import { skipCommandTerm } from "../term";
import { createLeadingDocs } from "./docBlock";
import { readFunctionHeader } from "./header";

type ParseCommand = (parserState: ParseState) => NodeResult<CommandNode>;

export function parseFunctionDefinition({
	parserState,
	parseBodyCommand,
}: {
	readonly parserState: ParseState;
	readonly parseBodyCommand: ParseCommand;
}): NodeResult<FunctionDefinitionNode> {
	const startState = skipTrivia(parserState);
	const startIndex = startState.index;
	const { header, parserState: afterHeader } = readFunctionHeader(startState);
	const body = readFunctionBody({
		parserState: skipCommandTerm(afterHeader),
		parseBodyCommand,
	});
	const postBodyRedirects = readTrailingRedirects(body.parserState);

	const tokens = tokenSlice({
		parserState: postBodyRedirects.parserState,
		startIndex,
		endIndexExclusive: postBodyRedirects.parserState.index,
	});
	const functionRange = enclosingRange(
		rangeFromTokens(tokens, body.node.range),
		[body.node, ...postBodyRedirects.redirects],
	);
	const leadingDoc = createLeadingDocs({
		context: postBodyRedirects.parserState.comments,
		tokens: postBodyRedirects.parserState.input.tokens,
		targetIndex: startIndex,
		targetRange: functionRange,
	});

	return {
		node: {
			kind: "functionDefinition",
			range: functionRange,
			header: { ...header, leadingDoc },
			body: body.node,
			postBodyRedirects: postBodyRedirects.redirects,
		},
		parserState: postBodyRedirects.parserState,
	};
}

function readFunctionBody({
	parserState,
	parseBodyCommand,
}: {
	readonly parserState: ParseState;
	readonly parseBodyCommand: ParseCommand;
}): NodeResult<FunctionBodyNode> {
	const current = skipTrivia(parserState);
	const token = currentToken(current);

	if (
		token.kind === "eof" ||
		token.kind === "newline" ||
		token.metadata.operatorKind === "semicolon"
	) {
		return missingFunctionBody(current, token);
	} else {
		return parseBodyCommand(current);
	}
}

function missingFunctionBody(
	parserState: ParseState,
	token: Token,
): NodeResult<UnknownNode> {
	const diagnosed = addDiagnostic({
		parserState,
		kind: "missingFunctionBody",
		message: "Missing function body",
		tokens: [token],
	});

	return {
		node: {
			kind: "unknown",
			range: token.range,
			reason: "missingFunctionBody",
		},
		parserState: diagnosed,
	};
}
