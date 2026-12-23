import type { FuncArg } from "../../getFunctions/type";
import type { FunctionTarget } from "../../refreshFunctions/target";
import { literalWord } from "../../refreshFunctions/word";
import { appendItems } from "../../util/appendItems";
import { collectArray } from "../../util/collectArray";
import type { AstNode, SimpleCommandNode, WordNode } from "../../zshParser/ast";
import { foldAst } from "../../zshParser/ast/traversal/foldAst";
import { argumentByName } from "./argumentByName";
import type { Cursor } from "./cursor";
import { parameterName } from "./parameterName";

function initializer(word: WordNode): string | null {
	const expansions = word.parts.filter(
		(part) =>
			part.kind === "variableReference" || part.kind === "parameterExpansion",
	);

	if (expansions.length !== 1) {
		return null;
	}

	const expansion = expansions[0];
	const start = expansion.range.start.offset - word.range.start.offset;
	const end = expansion.range.end.offset - word.range.start.offset;
	const before = word.raw.slice(0, start);
	const after = word.raw.slice(end);

	const suffix =
		before === '"' && after.endsWith('"') ? after.slice(0, -1) : after;

	if (
		!(before === "" || before === '"') ||
		(suffix !== "" &&
			!(
				expansion.kind === "variableReference" &&
				suffix.startsWith("[") &&
				suffix.endsWith("]")
			))
	) {
		return null;
	}

	if (before === '"' && !after.endsWith('"')) {
		return null;
	}

	return expansion.kind === "parameterExpansion"
		? expansion.raw
		: "$" + expansion.name.value + suffix;
}

function namedReply(
	command: SimpleCommandNode,
	cursor: Pick<Cursor, "position">,
): string | null {
	const sublist = cursor.position.path
		.toReversed()
		.find(
			(node) =>
				node.kind === "sublist" &&
				node.range.start.offset <= command.range.start.offset,
		);

	if (sublist?.kind !== "sublist") {
		return null;
	}

	const index = sublist.rest.findIndex(
		(rest) => rest.pipeline.first === command,
	);

	if (index < 0 || sublist.rest[index].operator.type !== "andIf") {
		return null;
	}

	const preceding =
		index === 0 ? sublist.first : sublist.rest[index - 1].pipeline;

	if (preceding.rest.length || preceding.first.kind !== "simpleCommand") {
		return null;
	}

	const previous = preceding.first;

	if (
		!previous.invocation.commandName ||
		literalWord(previous.invocation.commandName.word) !== "z.arg.named"
	) {
		return null;
	}

	return previous.invocation.arguments[0]
		? literalWord(previous.invocation.arguments[0])
		: null;
}

export function aliasArgument({
	target,
	cursor,
	name,
}: {
	readonly target: FunctionTarget;
	readonly cursor: Cursor;
	readonly name: string;
}): FuncArg | null {
	const allowed = new Set(cursor.position.path);

	return foldAst<AliasState>({
		root: target.definition.body,
		initial: { result: null, ancestors: collectArray() },
		reduce: ({ previous, node, depth }) => {
			const ancestors = appendItems(previous.ancestors.slice(0, depth), node);
			const progress = { ...previous, ancestors };

			if (
				node.range.start.offset >= cursor.position.offset ||
				node.kind === "functionDefinition"
			) {
				return { traversal: progress, control: "skip" };
			}

			const scoped =
				node.kind === "list" ||
				node.kind === "subshellCommand" ||
				node.kind === "commandSubstitution" ||
				node.kind === "processSubstitution";

			if (scoped && !allowed.has(node)) {
				return { traversal: progress, control: "skip" };
			}

			if (node.kind !== "simpleCommand") {
				return { traversal: progress };
			}

			const result = resolveAssignment({
				node,
				name,
				target,
				cursor: {
					...cursor,
					position: { ...cursor.position, path: ancestors },
				},
				previous: previous.result,
			});

			return { traversal: { ancestors, result } };
		},
	}).result;
}

type AssignmentLookup = {
	readonly node: SimpleCommandNode;
	readonly name: string;
	readonly target: FunctionTarget;
	readonly cursor: Cursor;
	readonly previous: FuncArg | null;
};

function resolveAssignment({
	node,
	name,
	target,
	cursor,
	previous,
}: AssignmentLookup): FuncArg | null {
	const declaration =
		node.semantic.role === "declaration" ? node.semantic.declaration : null;
	const assignments =
		declaration?.assignments ??
		(node.invocation.commandName ? [] : node.prefix.prefixAssignments);
	const result = assignments.reduce((current, assignment) => {
		if (
			assignment.target.name.value !== name ||
			assignment.range.start.offset >= cursor.position.offset
		) {
			return current;
		}

		const raw = assignment.value ? initializer(assignment.value.value) : null;

		if (!raw) {
			return null;
		}

		const key =
			raw === "$REPLY" ? namedReply(node, cursor) : parameterName(raw);

		return assignment.operator === "=" && !assignment.target.subscript
			? argumentByName(target, key)
			: null;
	}, previous);

	return declaration?.names.some((variable) => variable.value === name)
		? null
		: result;
}
type AliasState = {
	readonly result: FuncArg | null;
	readonly ancestors: ReadonlyArray<AstNode>;
};
