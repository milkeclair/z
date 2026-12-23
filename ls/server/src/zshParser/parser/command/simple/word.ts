import type { CommandNameNode, WordNode } from "../../../ast";
import type { Token } from "../../../lexer";
import { readWordNode } from "../../word/composite";
import { assignmentFromWord } from "./assign";
import { precommandModifierType, readPrecommandModifier } from "./modifier";
import type { SimpleCommandAccumulator } from "./types";

export function readCommandWord(
	parts: SimpleCommandAccumulator,
	token: Token,
): SimpleCommandAccumulator {
	const modifierType = parts.commandName
		? null
		: precommandModifierType(token.value);
	const word = readWordNode(parts.parserState);
	const assignment = assignmentFromWord(word.node);

	if (modifierType && acceptsPrecommandModifier(parts, modifierType)) {
		const modifier = readPrecommandModifier(parts.parserState, modifierType);

		return {
			...parts,
			parserState: modifier.parserState,
			syntaxEndIndex: modifier.parserState.index,
			precommandModifiers: [...parts.precommandModifiers, modifier.node],
		};
	} else if (!parts.commandName && assignment) {
		return {
			...parts,
			parserState: word.parserState,
			syntaxEndIndex: word.parserState.index,
			prefixAssignments: [...parts.prefixAssignments, assignment],
		};
	} else if (!parts.commandName) {
		return {
			...parts,
			parserState: word.parserState,
			syntaxEndIndex: word.parserState.index,
			commandName: createCommandName(word.node),
		};
	} else {
		return {
			...parts,
			parserState: word.parserState,
			syntaxEndIndex: word.parserState.index,
			arguments: [...parts.arguments, word.node],
		};
	}
}

function acceptsPrecommandModifier(
	parts: SimpleCommandAccumulator,
	modifierType: NonNullable<ReturnType<typeof precommandModifierType>>,
): boolean {
	return modifierType !== "nocorrect" || parts.precommandModifiers.length === 0;
}

function createCommandName(word: WordNode): CommandNameNode {
	return {
		kind: "commandName",
		range: word.range,
		value: word.raw,
		word,
	};
}
