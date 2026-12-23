import type { CommandNameNode, WordNode } from "../../../ast";
import type { Token } from "../../../lexer";
import { readWordNode } from "../../word/composite";
import { assignmentFromWord } from "./assign";
import { readPrecommandModifier } from "./modifier";
import { precommandModifierType } from "./modifier/precommandModifierType";
import type { SimpleCommandAccumulator } from "./types";

export function readCommandWord(
	parts: SimpleCommandAccumulator,
	token: Pick<Token, "value">,
): SimpleCommandAccumulator {
	const modifierType = parts.invocation.commandName
		? null
		: precommandModifierType(token.value);
	const word = readWordNode(parts.parserState);
	const assignment = assignmentFromWord(word.node);

	if (modifierType && acceptsPrecommandModifier(parts, modifierType)) {
		const modifier = readPrecommandModifier(parts.parserState, modifierType);

		return {
			...parts,
			parserState: modifier.parserState,
			span: { ...parts.span, syntaxEndIndex: modifier.parserState.index },
			prefix: {
				...parts.prefix,
				precommandModifiers: [
					...parts.prefix.precommandModifiers,
					modifier.node,
				],
			},
		};
	} else if (!parts.invocation.commandName && assignment) {
		return {
			...parts,
			parserState: word.parserState,
			span: { ...parts.span, syntaxEndIndex: word.parserState.index },
			prefix: {
				...parts.prefix,
				prefixAssignments: [...parts.prefix.prefixAssignments, assignment],
			},
		};
	} else if (!parts.invocation.commandName) {
		return {
			...parts,
			parserState: word.parserState,
			span: { ...parts.span, syntaxEndIndex: word.parserState.index },
			invocation: {
				...parts.invocation,
				commandName: createCommandName(word.node),
			},
		};
	} else {
		return {
			...parts,
			parserState: word.parserState,
			span: { ...parts.span, syntaxEndIndex: word.parserState.index },
			invocation: {
				...parts.invocation,
				arguments: [...parts.invocation.arguments, word.node],
			},
		};
	}
}

function acceptsPrecommandModifier(
	parts: Pick<SimpleCommandAccumulator, "prefix">,
	modifierType: NonNullable<ReturnType<typeof precommandModifierType>>,
): boolean {
	return (
		modifierType !== "nocorrect" ||
		parts.prefix.precommandModifiers.length === 0
	);
}

function createCommandName(word: WordNode): CommandNameNode {
	return {
		kind: "commandName",
		range: word.range,
		value: word.raw,
		word,
	};
}
