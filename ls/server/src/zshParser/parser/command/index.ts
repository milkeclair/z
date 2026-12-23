import type { CommandNode } from "../../ast";
import { isCommandBoundary } from "../boundary";
import type { ParserContext } from "../context";
import type { NodeResult, ParseState } from "../state";
import { addDiagnostic, currentToken, skipTrivia } from "../state";
import { enterNesting } from "../state/nesting";
import { isCompoundStart, parseCompoundCommand } from "./compound";
import { isFunctionDefinitionStart, parseFunctionDefinition } from "./function";
import { parseGroupCommand } from "./group";
import { parseOpaqueCommandIfStart } from "./opaque";
import { parseSimpleCommand } from "./simple";
import { parseSubshellCommand } from "./subshell";
import { createUnknownCommand } from "./unknown";

export function parseCommand(input: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly readPostBodyRedirects?: boolean;
}): NodeResult<CommandNode> {
	const parserState = skipTrivia(input.parserState);
	const nesting = enterNesting(parserState.nesting);

	if (parserState.stopped || nesting.kind === "limit") {
		const diagnosed = parserState.stopped
			? parserState
			: addDiagnostic({
					parserState,
					kind: "nestingLimitExceeded",
					message: "Parser nesting limit exceeded",
					tokens: [currentToken(parserState)],
				});

		return {
			node: {
				kind: "unknown",
				reason: "nestingLimitExceeded",
				range: {
					start: currentToken(parserState).range.start,
					end: parserState.eof.range.end,
				},
			},
			parserState: {
				...diagnosed,
				stopped: true,
				index: parserState.tokens.length - 1,
			},
		};
	}

	const result = parseCommandInside({
		...input,
		parserState: { ...parserState, nesting: nesting.parserState },
	});

	return {
		node: result.node,
		parserState: { ...result.parserState, nesting: parserState.nesting },
	};
}

function parseCommandInside({
	parserState,
	context,
	readPostBodyRedirects = true,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly readPostBodyRedirects?: boolean;
}): NodeResult<CommandNode> {
	const current = skipTrivia(parserState);
	const token = currentToken(current);

	if (token.kind === "eof") {
		return createUnknownCommand(current, token, "Unexpected EOF in command");
	} else if (
		token.operatorKind === "rightBrace" ||
		token.operatorKind === "rightParen"
	) {
		return createUnknownCommand(
			current,
			token,
			`Unexpected token in command: ${token.value}`,
			{
				consume: false,
			},
		);
	} else if (isCommandBoundary(token)) {
		return createUnknownCommand(
			current,
			token,
			`Unexpected token in command: ${token.value}`,
		);
	} else if (isFunctionDefinitionStart(current)) {
		return parseFunctionDefinition({
			parserState: current,
			parseBodyCommand: (bodyState) =>
				parseCommand({
					parserState: bodyState,
					context,
					readPostBodyRedirects: false,
				}),
		});
	} else if (token.operatorKind === "leftBrace") {
		return parseGroupCommand({
			parserState: current,
			context,
			readPostBodyRedirects,
		});
	} else if (token.operatorKind === "leftParen") {
		return parseSubshellCommand({
			parserState: current,
			context,
			readPostBodyRedirects,
		});
	} else if (isCompoundStart(token)) {
		return parseCompoundCommand({
			parserState: current,
			context,
			readPostBodyRedirects,
		});
	} else {
		const opaqueCommand = parseOpaqueCommandIfStart({
			parserState: current,
			readPostBodyRedirects,
		});

		if (opaqueCommand) {
			return opaqueCommand;
		} else {
			return parseSimpleCommand(current);
		}
	}
}
