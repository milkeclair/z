import type { CommandNode } from "../../ast";
import { isCommandBoundary } from "../boundary";
import type { ParserContext } from "../context";
import type { NodeResult, ParseState } from "../state";
import { currentToken } from "../state/cursor";
import { addDiagnostic } from "../state/diagnostic";
import { enterNesting } from "../state/enterNesting";
import { skipTrivia } from "../state/trivia";
import { parseCompoundCommand } from "./compound";
import { isCompoundStart } from "./compound/isCompoundStart";
import { parseFunctionDefinition } from "./function";
import { startsFunctionDefinition } from "./function/detect";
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
	const nesting = enterNesting(parserState.control.nesting);

	if (parserState.control.stopped || nesting.kind === "limit") {
		const diagnosed = parserState.control.stopped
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
					end: parserState.input.eof.range.end,
				},
			},
			parserState: {
				...diagnosed,
				control: { ...diagnosed.control, stopped: true },
				index: parserState.input.tokens.length - 1,
			},
		};
	}

	const result = parseCommandInside({
		...input,
		parserState: {
			...parserState,
			control: { ...parserState.control, nesting: nesting.parserState },
		},
	});

	return {
		node: result.node,
		parserState: {
			...result.parserState,
			control: {
				...result.parserState.control,
				nesting: parserState.control.nesting,
			},
		},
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
		token.metadata.operatorKind === "rightBrace" ||
		token.metadata.operatorKind === "rightParen"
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
	} else if (token.metadata.operatorKind === "leftBrace") {
		return parseGroupCommand({
			parserState: current,
			context,
			readBodyRedirects,
		});
	} else if (token.metadata.operatorKind === "leftParen") {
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
