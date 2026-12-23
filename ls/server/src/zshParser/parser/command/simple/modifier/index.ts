import { again } from "../../../../../util/again";
import { appendItems } from "../../../../../util/appendItems";
import { collectArray } from "../../../../../util/collectArray";
import { done } from "../../../../../util/done";
import { loop } from "../../../../../util/loop";
import { numberRange } from "../../../../../util/numberRange";
import type {
	OptionNode,
	PrecommandModifierNode,
	PrecommandModifierType,
} from "../../../../ast";
import type { Token } from "../../../../lexer";
import { optionFromToken } from "../../../option";
import type { NodeResult, ParseState } from "../../../state";
import { advanceState } from "../../../state/advanceState";
import { currentToken } from "../../../state/cursor";
import { skipInlineTrivia } from "../../../state/skipInlineTrivia";
import { readWordNode } from "../../../word/composite";
import { startsProcessSubstitution } from "../../../word/composite/startsProcessSubstitution";
import { Dash } from "./dash";

export function readPrecommandModifier(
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
		const option = createPrecommandOption({
			type,
			token: currentToken(candidate),
			parserState: candidate,
		});

		return option
			? again({
					current: option.parserState,
					options: appendItems(progress.options, option.node),
				})
			: done({ options: progress.options, parserState: progress.current });
	});
}

function createPrecommandOption({
	type,
	token,
	parserState,
}: {
	readonly type: PrecommandModifierType;
	readonly token: Token;
	readonly parserState: ParseState;
}): NodeResult<OptionNode> | null {
	if (token.kind !== "word") {
		return null;
	} else if (type === "command" && isCommandOption(token.value)) {
		return {
			node: optionFromToken(token, null),
			parserState: advanceState(parserState),
		};
	} else if (type === "exec" && takesExecValue(token.value)) {
		return execValueOption(token, parserState);
	} else if (type === "exec" && acceptsExecFlag(token.value)) {
		return {
			node: optionFromToken(token, null),
			parserState: advanceState(parserState),
		};
	} else {
		return null;
	}
}

function execValueOption(
	token: Token,
	parserState: ParseState,
): NodeResult<OptionNode> {
	const valueState = skipInlineTrivia(advanceState(parserState));
	const valueToken = currentToken(valueState);

	if (
		valueToken.kind === "word" ||
		startsProcessSubstitution(valueState.input.tokens, valueState.index)
	) {
		const value = readWordNode(valueState);

		return {
			node: optionFromToken(token, value.node),
			parserState: value.parserState,
		};
	} else {
		return {
			node: optionFromToken(token, null),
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
	return value.length > 1 && value[0] === Dash && hasCommandFlags(value, 1);
}

function takesExecValue(value: string): boolean {
	return value === "-a";
}

function acceptsExecFlag(value: string): boolean {
	return value.length > 1 && value[0] === Dash && hasExecFlags(value, 1);
}

function hasCommandFlags(value: string, index: number): boolean {
	return numberRange({ start: index, end: value.length }).every((cursor) =>
		"pvV".includes(value[cursor]),
	);
}

function hasExecFlags(value: string, index: number): boolean {
	return numberRange({ start: index, end: value.length }).every((cursor) =>
		"cl".includes(value[cursor]),
	);
}
