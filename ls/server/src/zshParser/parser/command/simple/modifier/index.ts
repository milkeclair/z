import {
	appendItems,
	collectArray,
	numberRange,
} from "../../../../../util/collections";
import { again, done, loop } from "../../../../../util/loop";
import type {
	OptionNode,
	PrecommandModifierNode,
	PrecommandModifierType,
} from "../../../../ast";
import type { Token } from "../../../../lexer";
import { createOptionNodeFromToken } from "../../../option";
import type { NodeResult, ParseState } from "../../../state";
import { advanceState, currentToken, skipInlineTrivia } from "../../../state";
import { readWordNode } from "../../../word/composite";
import { isProcessSubstitutionStart } from "../../../word/composite/token";

const Dash = "-";

export function precommandModifierType(
	value: string,
): PrecommandModifierType | null {
	if (value === Dash) {
		return "dash";
	} else if (
		value === "builtin" ||
		value === "command" ||
		value === "exec" ||
		value === "noglob" ||
		value === "nocorrect"
	) {
		return value;
	} else {
		return null;
	}
}

export function readPrecommandModifierNode(
	parserState: ParseState,
	type: PrecommandModifierType,
): NodeResult<PrecommandModifierNode> {
	const token = currentToken(parserState);
	const result = readPrecommandOptions({
		parserState: advanceState(parserState),
		type,
		options: [],
	});

	return {
		node: {
			kind: "precommandModifier",
			range: precommandModifierRange(token.range, result.options),
			type,
			options: result.options,
		},
		parserState: result.parserState,
	};
}

type OptionsResult = {
	readonly options: readonly OptionNode[];
	readonly parserState: ParseState;
};

function readPrecommandOptions({
	parserState,
	type,
	options,
}: {
	readonly parserState: ParseState;
	readonly type: PrecommandModifierType;
	readonly options: readonly OptionNode[];
}): OptionsResult {
	const initial = { current: parserState, options: collectArray(options) };

	return loop<typeof initial, OptionsResult>(initial, (progress) => {
		const candidate = skipInlineTrivia(progress.current);
		const option = createPrecommandOption(
			type,
			currentToken(candidate),
			candidate,
		);

		return option
			? again({
					current: option.parserState,
					options: appendItems(progress.options, option.node),
				})
			: done({ options: progress.options, parserState: progress.current });
	});
}

function createPrecommandOption(
	type: PrecommandModifierType,
	token: Token,
	parserState: ParseState,
): NodeResult<OptionNode> | null {
	if (token.kind !== "word") {
		return null;
	} else if (type === "command" && isCommandOption(token.value)) {
		return {
			node: createOptionNodeFromToken(token, null),
			parserState: advanceState(parserState),
		};
	} else if (type === "exec" && isExecValueOption(token.value)) {
		return createExecValueOption(token, parserState);
	} else if (type === "exec" && isExecFlagOption(token.value)) {
		return {
			node: createOptionNodeFromToken(token, null),
			parserState: advanceState(parserState),
		};
	} else {
		return null;
	}
}

function createExecValueOption(
	token: Token,
	parserState: ParseState,
): NodeResult<OptionNode> {
	const valueState = skipInlineTrivia(advanceState(parserState));
	const valueToken = currentToken(valueState);

	if (
		valueToken.kind === "word" ||
		isProcessSubstitutionStart(valueState.tokens, valueState.index)
	) {
		const value = readWordNode(valueState);

		return {
			node: createOptionNodeFromToken(token, value.node),
			parserState: value.parserState,
		};
	} else {
		return {
			node: createOptionNodeFromToken(token, null),
			parserState: advanceState(parserState),
		};
	}
}

function precommandModifierRange(
	range: PrecommandModifierNode["range"],
	options: PrecommandModifierNode["options"],
): PrecommandModifierNode["range"] {
	const lastOption = options[options.length - 1];

	if (lastOption) {
		return {
			start: range.start,
			end: lastOption.range.end,
		};
	} else {
		return range;
	}
}

function isCommandOption(value: string): boolean {
	return (
		value.length > 1 &&
		value[0] === Dash &&
		containsOnlyCommandOptionChars(value, 1)
	);
}

function isExecValueOption(value: string): boolean {
	return value === "-a";
}

function isExecFlagOption(value: string): boolean {
	return (
		value.length > 1 &&
		value[0] === Dash &&
		containsOnlyExecFlagOptionChars(value, 1)
	);
}

function containsOnlyCommandOptionChars(value: string, index: number): boolean {
	return numberRange(index, value.length).every((cursor) =>
		"pvV".includes(value[cursor]),
	);
}

function containsOnlyExecFlagOptionChars(
	value: string,
	index: number,
): boolean {
	return numberRange(index, value.length).every((cursor) =>
		"cl".includes(value[cursor]),
	);
}
