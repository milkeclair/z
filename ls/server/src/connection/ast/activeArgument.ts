import type { FuncArg } from "../../getFunctions/type";
import type { FunctionTarget } from "../../refreshFunctions/target";
import { literalWord } from "../../refreshFunctions/word";
import { namedKey } from "../../resolution/namedKey";
import { addValue } from "../../util/addValue";
import { makeSet } from "../../util/makeSet";
import { takeWhile } from "../../util/takeWhile";
import { argumentAt } from "./argumentAt";
import { callAt } from "./callAt";
import type { Cursor } from "./cursor";

export function activeArgument(
	target: Pick<FunctionTarget, "info">,
	cursor: Cursor,
): {
	readonly argument: FuncArg;
	readonly index: number;
} | null {
	const command = callAt(cursor);

	if (
		!command?.invocation.commandName ||
		cursor.position.offset <= command.invocation.commandName.range.end.offset
	) {
		return null;
	}

	const current = argumentAt(cursor);
	const args = target.info.args;
	const key = current
		? (namedKey(current) ??
			(!current.quoting.quoted ? literalWord(current) : null))
		: null;
	const named = args.findIndex((arg) => arg.isNamed && arg.name === key);

	if (named >= 0) {
		return { argument: args[named], index: named };
	}

	const supplied = suppliedArguments({ command, current, cursor, args });
	const positional = args.findIndex(
		(argument) => !argument.isNamed && argument.position === supplied.position,
	);
	const rest =
		positional >= 0
			? positional
			: args.findIndex(
					(argument) =>
						!argument.isNamed &&
						(argument.name === "@" || argument.name === "*"),
				);
	const index =
		rest >= 0
			? rest
			: args.findIndex(
					(argument) => argument.isNamed && !supplied.used.has(argument.name),
				);

	return index < 0 ? null : { argument: args[index], index };
}

function suppliedArguments({
	command,
	current,
	cursor,
	args,
}: {
	readonly command: Pick<
		import("../../zshParser/ast").SimpleCommandNode,
		"invocation"
	>;
	readonly current: import("../../zshParser/ast").WordNode | null | undefined;
	readonly cursor: Pick<Cursor, "position">;
	readonly args: readonly FuncArg[];
}) {
	const supplied = takeWhile(
		Iterator.from(command.invocation.arguments),
		(word) =>
			word !== current && word.range.start.offset < cursor.position.offset,
	).reduce(
		(previous, word) => {
			const candidate = namedKey(word);

			return candidate &&
				args.some((argument) => argument.isNamed && argument.name === candidate)
				? {
						position: previous.position,
						used: addValue(previous.used, candidate),
					}
				: { used: previous.used, position: previous.position + 1 };
		},
		{ used: makeSet<string>(), position: 1 },
	);

	return supplied;
}
