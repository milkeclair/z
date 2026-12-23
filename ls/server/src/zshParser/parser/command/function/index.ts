import type {
	CommandNode,
	FunctionBodyNode,
	FunctionDefinitionNode,
	UnknownNode,
} from "../../../ast";
import type { Token } from "../../../lexer";
import { enclosingRange, rangeFromTokens } from "../../range";
import { readTrailingRedirects } from "../../redirect";
import type { NodeResult, ParseState } from "../../state";
import {
	addDiagnostic,
	currentToken,
	skipTrivia,
	tokenSlice,
} from "../../state";
import { skipCommandTerm } from "../term";
import { startsFunctionDefinition } from "./detect";
import { createLeadingDocs } from "./docBlock";
import { readFunctionHeader } from "./header";

type ParseCommand = (parserState: ParseState) => NodeResult<CommandNode>;

export { startsFunctionDefinition };

export function parseFunctionDefinition({
	parserState,
	parseBodyCommand,
}: {
	readonly parserState: ParseState;
	readonly parseBodyCommand: ParseCommand;
}): NodeResult<FunctionDefinitionNode> {
	const startState = skipTrivia(parserState);
	const startIndex = startState.index;
	const header = readFunctionHeader(startState);
	const body = readFunctionBody({
		parserState: skipCommandTerm(header.parserState),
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
		tokens: postBodyRedirects.parserState.tokens,
		targetIndex: startIndex,
		targetRange: functionRange,
	});

	return {
		node: {
			kind: "functionDefinition",
			range: functionRange,
			form: header.form,
			options: header.options,
			names: header.names,
			openParen: header.openParen,
			closeParen: header.closeParen,
			body: body.node,
			postBodyRedirects: postBodyRedirects.redirects,
			leadingDoc,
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
		token.operatorKind === "semicolon"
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
