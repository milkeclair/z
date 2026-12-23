import { literalWord } from "../refreshFunctions/word";
import { addValue } from "../util/addValue";
import { unionValues } from "../util/unionValues";
import type { SimpleCommandNode, WordNode } from "../zshParser/ast";
import type { Declarations } from "./facts";
import { moduleBuiltins } from "./modules";

export function collectDeclarations(
	command: SimpleCommandNode,
	sets: Declarations,
): Declarations {
	const name =
		command.invocation.commandName &&
		literalWord(command.invocation.commandName.word);

	if (name === "autoload") {
		const names = command.invocation.arguments.flatMap((word) => {
			const value = literalWord(word);

			return value && !value.startsWith("-") && !value.startsWith("+")
				? [value.slice(value.lastIndexOf("/") + 1)]
				: [];
		});

		return { ...sets, autoloads: unionValues(sets.autoloads, names) };
	}

	if (name === "zmodload") {
		return {
			...sets,
			builtins: unionValues(sets.builtins, moduleBuiltins(command)),
		};
	}

	if (name !== "alias") {
		return sets;
	}

	const aliasesByKind = command.invocation.arguments.reduce<AliasProgress>(
		collectAlias,
		{ target: "aliases", aliases: sets.aliasesByKind },
	).aliases;

	return { ...sets, aliasesByKind };
}

type AliasProgress = {
	readonly target: keyof Declarations["aliasesByKind"];
	readonly aliases: Declarations["aliasesByKind"];
};

function collectAlias(previous: AliasProgress, word: WordNode): AliasProgress {
	const value = literalWord(word);

	if (!value) {
		return previous;
	}

	const { aliases, target } = previous;

	if (value.startsWith("-")) {
		if (value.includes("s")) {
			return { aliases, target: "suffixAliases" };
		}

		return { aliases, target: value.includes("g") ? "globalAliases" : target };
	}

	const equals = value.indexOf("=");

	if (equals <= 0) {
		return previous;
	}

	return {
		target,
		aliases: {
			...aliases,
			[target]: addValue(aliases[target], value.slice(0, equals)),
		},
	};
}
