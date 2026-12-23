import { again } from "../../../../util/again";
import { appendItems } from "../../../../util/appendItems";
import { collectArray } from "../../../../util/collectArray";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { FunctionHeader, OptionNode, WordNode } from "../../../ast";
import type { Token } from "../../../lexer";
import { optionFromToken } from "../../option";
import type { ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { addDiagnostic } from "../../state/diagnostic";
import { skipTrivia } from "../../state/trivia";
import { createWordNode } from "../../word";
import { isFunctionKeyword } from "./isFunctionKeyword";

type HeaderResult = {
	readonly header: Omit<FunctionHeader, "leadingDoc">;
	readonly parserState: ParseState;
};

type ParenthesisResult = {
	readonly parentheses: FunctionHeader["parentheses"];
	readonly parserState: ParseState;
};

export function readFunctionHeader(parserState: ParseState): HeaderResult {
	const hasKeyword = isFunctionKeyword(currentToken(parserState));
	const { options, parserState: beforeNames } = hasKeyword
		? readFunctionOptions({
				parserState: advanceState(parserState),
				options: [],
			})
		: { options: [], parserState };
	const { names, parserState: afterNames } = readFunctionNames({
		parserState: beforeNames,
		names: [],
	});
	const { parentheses, parserState: afterHeader } =
		readOptionalParens(afterNames);

	return {
		header: {
			form: hasKeyword ? "functionKeyword" : "shCompatible",
			options,
			names,
			parentheses,
		},
		parserState: afterHeader,
	};
}

function readFunctionOptions({
	parserState,
	options,
}: {
	readonly parserState: ParseState;
	readonly options: readonly OptionNode[];
}): {
	readonly options: readonly OptionNode[];
	readonly parserState: ParseState;
} {
	const initial = {
		current: skipTrivia(parserState),
		collected: collectArray(options),
	};

	return loop<
		typeof initial,
		{
			readonly options: readonly OptionNode[];
			readonly parserState: ParseState;
		}
	>(initial, (progress) => {
		const token = currentToken(progress.current);

		return token.kind === "word" && token.value === "-T"
			? again({
					current: skipTrivia(advanceState(progress.current)),
					collected: appendItems(
						progress.collected,
						optionFromToken(token, null),
					),
				})
			: done({ options: progress.collected, parserState: progress.current });
	});
}

function readFunctionNames({
	parserState,
	names,
}: {
	readonly parserState: ParseState;
	readonly names: readonly WordNode[];
}): {
	readonly names: readonly WordNode[];
	readonly parserState: ParseState;
} {
	const initial = {
		current: skipTrivia(parserState),
		collected: collectArray(names),
	};

	return loop<
		typeof initial,
		{
			readonly names: readonly WordNode[];
			readonly parserState: ParseState;
		}
	>(initial, (progress) => {
		const token = currentToken(progress.current);

		return token.kind === "word" && !isFunctionKeyword(token)
			? again({
					current: skipTrivia(advanceState(progress.current)),
					collected: appendItems(progress.collected, createWordNode(token)),
				})
			: done({ names: progress.collected, parserState: progress.current });
	});
}

function readOptionalParens(parserState: ParseState): ParenthesisResult {
	const current = skipTrivia(parserState);
	const openParen = currentToken(current);

	if (openParen.metadata.operatorKind !== "leftParen") {
		return {
			parentheses: { open: null, close: null },
			parserState: current,
		};
	} else {
		return readCloseParen(current, openParen);
	}
}

function readCloseParen(
	parserState: ParseState,
	openParen: Token,
): ParenthesisResult {
	const closeState = skipTrivia(advanceState(parserState));
	const closeParen = currentToken(closeState);

	if (closeParen.metadata.operatorKind === "rightParen") {
		return {
			parentheses: { open: openParen.range, close: closeParen.range },
			parserState: advanceState(closeState),
		};
	} else {
		const diagnosed = addDiagnostic({
			parserState: closeState,
			kind: "missingClosingParen",
			message: "Missing closing parenthesis in function definition",
			tokens: [openParen],
		});

		return {
			parentheses: { open: openParen.range, close: null },
			parserState: diagnosed,
		};
	}
}
