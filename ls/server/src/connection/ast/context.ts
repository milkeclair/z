import { pathToFileURL } from "url";
import type { CodeProgram } from "../../embeddedCode";
import type { FuncArg } from "../../getFunctions/type";
import type { FunctionSnapshot } from "../../refreshFunctions/main";
import type { FunctionTarget } from "../../refreshFunctions/target";
import { literalWord } from "../../refreshFunctions/word";
import {
	addValue,
	makeSet,
	takeWhile,
	unionValues,
} from "../../util/collections";
import { again, done, loop } from "../../util/loop";
import type { FunctionDefinitionNode, WordNode } from "../../zshParser/ast";
import type { Cursor } from "./cursor";
import { callAt, functionCommand, inside } from "./cursor";
import { namedKey } from "./word";

function closest(
	candidates: readonly FunctionTarget[],
	offset: number,
): FunctionTarget | null {
	return (
		candidates.findLast(
			(target) => target.location.nameNode.range.start.offset <= offset,
		) ??
		candidates[0] ??
		null
	);
}

export function resolveFunction({
	snapshot,
	name,
	cursor,
}: {
	readonly snapshot: FunctionSnapshot;
	readonly name: string;
	readonly cursor: Pick<Cursor, "file" | "program" | "targets"> & {
		readonly position: Pick<Cursor["position"], "offset">;
	};
}): FunctionTarget | null {
	type Search = {
		readonly program: CodeProgram | undefined;
		readonly offset: number;
	};

	return loop<Search, FunctionTarget | null>(
		{ program: cursor.program, offset: cursor.position.offset },
		(current) => {
			if (current.program) {
				const local = closest(
					current.program.scope.targets.get(name) ?? [],
					current.offset,
				);

				return local
					? done(local)
					: again({
							program: current.program.nesting.parent,
							offset: current.program.sourceText.word.range.start.offset,
						});
			}

			const own = closest(cursor.targets?.get(name) ?? [], current.offset);

			if (own) {
				return done(own);
			}

			const candidates = snapshot.targets.get(name) ?? [];
			const uri = fileUri(cursor.file.origin.sourceFile);
			const local = candidates.filter(
				(candidate) => candidate.location.uri === uri,
			);

			return done(closest(local, current.offset) ?? candidates[0] ?? null);
		},
	);
}

/** 内側のローカルな名前を候補へ加え、公開索引は変更しない。 */
export function candidateNames(
	snapshot: FunctionSnapshot,
	cursor: Cursor,
): ReadonlySet<string> {
	type Names = {
		readonly program: CodeProgram | undefined;
		readonly names: ReadonlySet<string>;
	};

	const initial: Names = {
		program: cursor.program,
		names: unionValues(
			makeSet(snapshot.targets.keys()),
			cursor.targets?.keys() ?? [],
		),
	};

	return loop<Names, ReadonlySet<string>>(initial, (current) =>
		current.program
			? again({
					program: current.program.nesting.parent,
					names: unionValues(
						current.names,
						current.program.scope.targets.keys(),
					),
				})
			: done(new Set(current.names)),
	);
}

function fileUri(sourceFile: string): string {
	return pathToFileURL(sourceFile).href;
}

function declarationAt(
	snapshot: FunctionSnapshot,
	cursor: Cursor,
): FunctionTarget | null {
	for (const node of cursor.position.path.toReversed()) {
		if (node.kind !== "functionDefinition") {
			continue;
		}

		const word = node.header.names.find((name) =>
			inside(name.range, cursor.position.offset),
		);

		if (!word) {
			return null;
		}

		const name = literalWord(word);

		return name
			? ((cursor.program?.scope.targets ?? cursor.targets ?? snapshot.targets)
					.get(name)
					?.find((target) => target.location.nameNode === word) ?? null)
			: null;
	}

	return null;
}

export function ownerFunction(
	snapshot: FunctionSnapshot,
	cursor: Cursor,
): FunctionTarget | null {
	const definition = cursor.position.path
		.toReversed()
		.find(
			(node): node is FunctionDefinitionNode =>
				node.kind === "functionDefinition",
		);

	if (!definition) {
		return null;
	}

	for (const word of definition.header.names) {
		const name = literalWord(word);
		const target = name
			? (cursor.program?.scope.targets ?? cursor.targets ?? snapshot.targets)
					.get(name)
					?.find((candidate) => candidate.definition === definition)
			: null;

		if (target) {
			return target;
		}
	}

	return null;
}

export function calledFunction(
	snapshot: FunctionSnapshot,
	cursor: Cursor,
): FunctionTarget | null {
	const command = callAt(cursor);

	if (!command?.invocation.commandName || !functionCommand(command)) {
		return null;
	}

	const name = literalWord(command.invocation.commandName.word);

	return name ? resolveFunction({ snapshot, name, cursor }) : null;
}

export function targetAtName(
	snapshot: FunctionSnapshot,
	cursor: Cursor,
): {
	readonly target: FunctionTarget;
	readonly word: WordNode;
} | null {
	const declared = declarationAt(snapshot, cursor);

	if (declared) {
		return { target: declared, word: declared.location.nameNode };
	}

	const command = callAt(cursor);
	const word = command?.invocation.commandName?.word;

	if (!word || !inside(word.range, cursor.position.offset)) {
		return null;
	}

	const target = calledFunction(snapshot, cursor);

	return target ? { target, word } : null;
}

export function argumentAt(cursor: Cursor): WordNode | null {
	return (
		callAt(cursor)?.invocation.arguments.find((word) =>
			inside(word.range, cursor.position.offset),
		) ?? null
	);
}

export function activeArgument(
	target: FunctionTarget,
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

	const supplied = takeWhile(
		Iterator.from(command.invocation.arguments),
		(word) =>
			word !== current && word.range.start.offset < cursor.position.offset,
	).reduce(
		(previous, word) => {
			const candidate = namedKey(word);

			return candidate &&
				args.some((argument) => argument.isNamed && argument.name === candidate)
				? { ...previous, used: addValue(previous.used, candidate) }
				: { ...previous, position: previous.position + 1 };
		},
		{ used: makeSet<string>(), position: 1 },
	);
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
