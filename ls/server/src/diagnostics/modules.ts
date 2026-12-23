import { literalWord } from "../refreshFunctions/word";
import { addValue } from "../util/addValue";
import { again } from "../util/again";
import { deleteValue } from "../util/deleteValue";
import { done } from "../util/done";
import { loop } from "../util/loop";
import { makeSet } from "../util/makeSet";
import { unionValues } from "../util/unionValues";
import type { SimpleCommandNode } from "../zshParser/ast";

const BUILTINS: ReadonlyMap<string, readonly string[]> = new Map([
	["zsh/datetime", ["strftime"]],
	["zsh/net/tcp", ["ztcp"]],
	[
		"zsh/system",
		["syserror", "sysopen", "sysread", "sysseek", "syswrite", "zsystem"],
	],
	["zsh/zpty", ["zpty"]],
	["zsh/zselect", ["zselect"]],
]);

export function moduleBuiltins(
	command: Pick<SimpleCommandNode, "prefix" | "invocation">,
): readonly string[] {
	if (
		command.prefix.precommandModifiers.some(
			(modifier) =>
				modifier.type === "command" &&
				modifier.options.some(
					(option) => option.name.includes("v") || option.name.includes("V"),
				),
		)
	) {
		return [];
	}

	const values = command.invocation.arguments.map((word) => literalWord(word));

	if (!values.every((value): value is string => value !== null)) {
		return [];
	}

	const { index, options } = readOptions(values);
	const modules = values.slice(index);

	if (!modules.length) {
		return [];
	}

	if (options.has("F")) {
		return moduleFeatures(options, modules);
	}

	if (options.has("a")) {
		if ([...options].some((flag) => !"abi".includes(flag))) {
			return [];
		}

		return modules.length > 1 ? modules.slice(1) : modules;
	}

	if ([...options].some((flag) => !"is".includes(flag))) {
		return [];
	}

	return modules.flatMap((module) => BUILTINS.get(module) ?? []);
}

function readOptions(values: string[]) {
	const initial = { index: 0, options: makeSet<string>() };
	const parsed = loop<typeof initial, typeof initial>(initial, (progress) => {
		const option = values[progress.index];

		if (!option?.startsWith("-")) {
			return done(progress);
		}

		return option === "--"
			? done({ ...progress, index: progress.index + 1 })
			: again({
					index: progress.index + 1,
					options: unionValues(progress.options, option.slice(1)),
				});
	});
	const { index, options } = parsed;

	return { index, options };
}

function moduleFeatures(
	options: ReadonlySet<string>,
	modules: readonly string[],
): readonly string[] {
	if ([...options].some((flag) => !"Fa".includes(flag))) {
		return [];
	}

	const builtins = modules.slice(1).reduce((previous, feature) => {
		if (feature.startsWith("b:")) {
			return addValue(previous, feature.slice(2));
		}

		if (feature.startsWith("+b:")) {
			return addValue(previous, feature.slice("+b:".length));
		}

		return feature.startsWith("-b:")
			? deleteValue(previous, feature.slice("-b:".length))
			: previous;
	}, makeSet<string>());

	return [...builtins];
}
