import { literalWord } from "../refreshFunctions/word";
import { addValue } from "../util/addValue";
import { unionValues } from "../util/unionValues";
import type { SimpleCommandNode } from "../zshParser/ast";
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

	type Target = "aliases" | "globalAliases" | "suffixAliases";

	return command.invocation.arguments.reduce<{
		readonly target: Target;
		readonly sets: Declarations;
	}>(
		(previous, word) => {
			const value = literalWord(word);

			if (!value) {
				return previous;
			}

			if (value.startsWith("-")) {
				const target = value.includes("s")
					? "suffixAliases"
					: value.includes("g")
						? "globalAliases"
						: previous.target;

				return { ...previous, target };
			}

			const equals = value.indexOf("=");

			return equals > 0
				? {
						...previous,
						sets: {
							...previous.sets,
							aliasesByKind: {
								...previous.sets.aliasesByKind,
								[previous.target]: addValue(
									previous.sets.aliasesByKind[previous.target],
									value.slice(0, equals),
								),
							},
						},
					}
				: previous;
		},
		{ target: "aliases", sets },
	).sets;
}
