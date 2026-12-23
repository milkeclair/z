import { appendItems, collectArray } from "../../../../util/collections";
import { again, done, loop } from "../../../../util/loop";
import type {
	FunctionDefinitionForm,
	OptionNode,
	WordNode,
} from "../../../ast";
import type { SourceRange, Token } from "../../../lexer";
import { createOptionNodeFromToken } from "../../option";
import type { ParseState } from "../../state";
import {
	addDiagnostic,
	advanceState,
	currentToken,
	skipTrivia,
} from "../../state";
import { createWordNode } from "../../word";
import { isFunctionKeyword } from "./detect";

type HeaderResult = {
	readonly form: FunctionDefinitionForm;
	readonly options: readonly OptionNode[];
	readonly names: readonly WordNode[];
	readonly openParen: SourceRange | null;
	readonly closeParen: SourceRange | null;
	readonly parserState: ParseState;
};

export function readFunctionHeader(parserState: ParseState): HeaderResult {
	if (isFunctionKeyword(currentToken(parserState))) {
		return readFunctionKeywordHeader(parserState);
	} else {
		return readShCompatibleHeader(parserState);
	}
}

function readFunctionKeywordHeader(parserState: ParseState): HeaderResult {
	const afterKeyword = skipTrivia(advanceState(parserState));
	const options = readFunctionOptions({
		parserState: afterKeyword,
		options: [],
	});
	const names = readFunctionNames({
		parserState: options.parserState,
		names: [],
	});
	const parens = readOptionalParens(names.parserState);

	return {
		form: "functionKeyword",
		options: options.options,
		names: names.names,
		openParen: parens.openParen,
		closeParen: parens.closeParen,
		parserState: parens.parserState,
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
						createOptionNodeFromToken(token, null),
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

function readOptionalParens(parserState: ParseState): {
	readonly openParen: SourceRange | null;
	readonly closeParen: SourceRange | null;
	readonly parserState: ParseState;
} {
	const current = skipTrivia(parserState);
	const openParen = currentToken(current);

	if (openParen.operatorKind !== "leftParen") {
		return {
			openParen: null,
			closeParen: null,
			parserState: current,
		};
	} else {
		return readCloseParen(current, openParen);
	}
}

function readCloseParen(
	parserState: ParseState,
	openParen: Token,
): {
	readonly openParen: SourceRange;
	readonly closeParen: SourceRange | null;
	readonly parserState: ParseState;
} {
	const closeState = skipTrivia(advanceState(parserState));
	const closeParen = currentToken(closeState);

	if (closeParen.operatorKind === "rightParen") {
		return {
			openParen: openParen.range,
			closeParen: closeParen.range,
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
			openParen: openParen.range,
			closeParen: null,
			parserState: diagnosed,
		};
	}
}

function readShCompatibleHeader(parserState: ParseState): HeaderResult {
	const names = readFunctionNames({
		parserState,
		names: [],
	});
	const parens = readOptionalParens(names.parserState);

	return {
		form: "shCompatible",
		options: [],
		names: names.names,
		openParen: parens.openParen,
		closeParen: parens.closeParen,
		parserState: parens.parserState,
	};
}
