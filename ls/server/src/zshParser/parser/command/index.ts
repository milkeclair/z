import type { CommandNode } from "../../ast";
import { isCommandBoundary } from "../boundary";
import type { ParserContext } from "../context";
import type { NodeResult, ParseState } from "../state";
import { addDiagnostic, currentToken, skipTrivia } from "../state";
import { enterNesting } from "../state/nesting";
import { isCompoundStart, parseCompoundCommand } from "./compound";
import { parseFunctionDefinition, startsFunctionDefinition } from "./function";
import { parseGroupCommand } from "./group";
import { parseOpaqueCommand } from "./opaque";
import { parseSimpleCommand } from "./simple";
import { parseSubshellCommand } from "./subshell";
import { createUnknownCommand } from "./unknown";

export function parseCommand(input: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly readBodyRedirects?: boolean;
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
	readBodyRedirects = true,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly readBodyRedirects?: boolean;
}): NodeResult<CommandNode> {
	const current = skipTrivia(parserState);
	const token = currentToken(current);

	if (token.kind === "eof") {
		return createUnknownCommand({
			parserState: current,
			token,
			message: "Unexpected EOF in command",
		});
	} else if (
		token.operatorKind === "rightBrace" ||
		token.operatorKind === "rightParen"
	) {
		return createUnknownCommand({
			parserState: current,
			token,
			message: `Unexpected token in command: ${token.value}`,
			options: {
				consume: false,
			},
		});
	} else if (isCommandBoundary(token)) {
		return createUnknownCommand({
			parserState: current,
			token,
			message: `Unexpected token in command: ${token.value}`,
		});
	} else if (startsFunctionDefinition(current)) {
		return parseFunctionDefinition({
			parserState: current,
			parseBodyCommand: (bodyState) =>
				parseCommand({
					parserState: bodyState,
					context,
					readBodyRedirects: false,
				}),
		});
	} else if (token.operatorKind === "leftBrace") {
		return parseGroupCommand({
			parserState: current,
			context,
			readBodyRedirects,
		});
	} else if (token.operatorKind === "leftParen") {
		return parseSubshellCommand({
			parserState: current,
			context,
			readBodyRedirects,
		});
	} else if (isCompoundStart(token)) {
		return parseCompoundCommand({
			parserState: current,
			context,
			readBodyRedirects,
		});
	} else {
		const opaqueCommand = parseOpaqueCommand({
			parserState: current,
			readBodyRedirects,
		});

		if (opaqueCommand) {
			return opaqueCommand;
		} else {
			return parseSimpleCommand(current);
		}
	}
}
