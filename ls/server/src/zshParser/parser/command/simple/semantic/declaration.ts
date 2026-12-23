import type {
	AssignNode,
	DeclarationKind,
	DeclarationSyntaxMode,
	OptionNode,
	PrecommandModifierType,
	SimpleCommandSemantic,
	VariableNameNode,
	WordNode,
} from "../../../../ast";
import { optionFromWord } from "../../../option/optionFromWord";
import { rangeWithinText } from "../../../rangeWithinText";
import { isVariableName } from "../../../word/isVariableName";
import { createVariableName } from "../../../word/variableName";
import { assignmentFromWord } from "../assign";
import type { CommandSemanticInput } from "../types";

const Empty = "";

const Dash = "-";

export function createDeclarationSemantic(
	parts: CommandSemanticInput,
): SimpleCommandSemantic | null {
	const kind = declarationKind(parts.invocation.commandName?.value ?? Empty);

	if (!kind || hasPrecommandModifier(parts, "command")) {
		return null;
	} else {
		return {
			role: "declaration",
			declaration: {
				kind,
				syntaxMode: declarationSyntaxMode(parts),
				options: parts.invocation.arguments.flatMap(createDeclarationOption),
				assignments: parts.invocation.arguments.flatMap(
					createDeclarationAssignment,
				),
				names: parts.invocation.arguments.flatMap(createDeclarationName),
			},
		};
	}
}

function declarationSyntaxMode(
	parts: CommandSemanticInput,
): DeclarationSyntaxMode {
	if (hasPrecommandModifier(parts, "builtin")) {
		return "builtinInterface";
	} else {
		return "reservedWord";
	}
}

function hasPrecommandModifier(
	parts: CommandSemanticInput,
	type: PrecommandModifierType,
): boolean {
	return parts.prefix.precommandModifiers.some(
		(modifier) => modifier.type === type,
	);
}

function createDeclarationOption(word: WordNode): readonly OptionNode[] {
	if (word.raw.startsWith(Dash) && word.raw !== Dash) {
		return [optionFromWord(word, null)];
	} else {
		return [];
	}
}

function createDeclarationAssignment(word: WordNode): readonly AssignNode[] {
	const assignment = assignmentFromWord(word);

	if (assignment) {
		return [assignment];
	} else {
		return [];
	}
}

function createDeclarationName(word: WordNode): readonly VariableNameNode[] {
	if (isVariableName(word.raw) && !assignmentFromWord(word)) {
		return [
			createVariableName({
				value: word.raw,
				range: rangeWithinText({
					range: word.range,
					text: word.raw,
					startOffset: 0,
					endOffset: word.raw.length,
				}),
			}),
		];
	} else {
		return [];
	}
}

function declarationKind(value: string): DeclarationKind | null {
	if (
		value === "local" ||
		value === "typeset" ||
		value === "export" ||
		value === "readonly" ||
		value === "declare" ||
		value === "integer" ||
		value === "float"
	) {
		return value;
	} else {
		return null;
	}
}
