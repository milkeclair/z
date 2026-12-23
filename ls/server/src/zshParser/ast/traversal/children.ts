import type { AstNode } from "..";
import { concat } from "./concat";
import { fromArray } from "./fromArray";
import { many } from "./many";
import { one } from "./one";

export type ChildCursor = {
	readonly node: AstNode;
	readonly tail: () => ChildCursor | null;
};

function pairs<T>({
	items,
	select,
	index = 0,
}: {
	readonly items: readonly T[];
	readonly select: (item: T) => readonly [AstNode, AstNode];
	readonly index?: number;
}): ChildCursor | null {
	const item = items[index];

	return item
		? concat(fromArray(select(item)), () =>
				pairs({ items, select, index: index + 1 }),
			)
		: null;
}

export function syntaxChildCursor(node: AstNode): ChildCursor | null {
	switch (node.kind) {
		case "file":
			return many(one(node.body), one(node.source.eof));
		case "list":
			return fromArray(node.items);
		case "listItem":
			return many(one(node.sublist), one(node.terminator));
		case "sublist":
			return many(
				one(node.first),
				pairs({
					items: node.rest,
					select: (item) => [item.operator, item.pipeline],
				}),
			);
		case "pipeline":
			return many(
				one(node.prefix.timing),
				one(node.prefix.modifier),
				one(node.first),
				pairs({
					items: node.rest,
					select: (item) => [item.operator, item.command],
				}),
			);
		case "simpleCommand":
			return many(
				fromArray(node.prefix.precommandModifiers),
				fromArray(node.prefix.prefixAssignments),
				one(node.invocation.commandName),
				fromArray(node.invocation.arguments),
				fromArray(node.invocation.redirects),
			);
		case "functionDefinition":
			return many(
				fromArray(node.header.options),
				fromArray(node.header.names),
				one(node.body),
				fromArray(node.postBodyRedirects),
			);
		case "groupCommand":
			return many(
				one(node.body),
				one(node.block.always),
				fromArray(node.postBodyRedirects),
			);
		case "alwaysClause":
			return one(node.body);
		case "subshellCommand":
			return many(one(node.body), fromArray(node.postBodyRedirects));
		case "ifCommand":
			return many(
				fromArray(node.branches),
				one(node.elseBody),
				fromArray(node.syntax.postBodyRedirects),
			);
		case "ifBranch":
			return many(one(node.condition), one(node.body));
		case "whileCommand":
		case "untilCommand":
			return many(
				one(node.condition),
				one(node.body),
				fromArray(node.syntax.postBodyRedirects),
			);
		case "forCommand":
		case "selectCommand":
		case "foreachCommand":
			return many(
				fromArray(node.header.variables),
				fromArray(node.header.words ?? []),
				one(node.header.arithmetic),
				one(node.body),
				fromArray(node.syntax.postBodyRedirects),
			);
		case "repeatCommand":
			return many(
				one(node.count),
				one(node.body),
				fromArray(node.syntax.postBodyRedirects),
			);
		case "caseCommand":
			return many(
				one(node.subject),
				fromArray(node.arms),
				fromArray(node.syntax.postBodyRedirects),
			);
		case "caseArm":
			return many(fromArray(node.patterns), one(node.body));
		case "opaqueCommand":
			return fromArray(node.postBodyRedirects);
		case "precommandModifier":
			return fromArray(node.options);
		case "commandName":
			return one(node.word);
		case "option":
			return one(node.value);
		case "assign":
			return many(
				one(node.target.name),
				one(node.target.subscript),
				one(node.value),
			);
		case "variableValue":
			return one(node.value);
		case "word":
			return fromArray(node.parts);
		case "variableReference":
			return one(node.name);
		case "commandSubstitution":
		case "processSubstitution":
			return one(node.body);
		case "redirect":
			return many(one(node.target), one(node.hereDocument));
		case "hereDocument":
		case "docBlock":
		case "comment":
		case "eof":
		case "unknown":
		case "logicalOperator":
		case "pipelineOperator":
		case "pipelineModifier":
		case "pipelineTiming":
		case "terminator":
		case "variableName":
		case "stringLiteral":
		case "parameterExpansion":
		case "arithmeticExpansion":
			return null;
	}

	const exhaustive: never = node;

	return exhaustive;
}
