import type { AstNode } from "..";
import { concat } from "./concat";
import { fromArray } from "./fromArray";
import { many } from "./many";
import { one } from "./one";
import { type Visitors, visitNode } from "./visitNode";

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
	return visitNode({ node, visitors: children, context: undefined });
}

function conditionLoopChildren(
	node: Extract<AstNode, { kind: "whileCommand" | "untilCommand" }>,
): ChildCursor | null {
	return many(
		one(node.condition),
		one(node.body),
		fromArray(node.syntax.postBodyRedirects),
	);
}

function iterationChildren(
	node: Extract<
		AstNode,
		{ kind: "forCommand" | "selectCommand" | "foreachCommand" }
	>,
): ChildCursor | null {
	return many(
		fromArray(node.header.variables),
		fromArray(node.header.words ?? []),
		one(node.header.arithmetic),
		one(node.body),
		fromArray(node.syntax.postBodyRedirects),
	);
}

function substitutionChildren(
	node: Extract<
		AstNode,
		{ kind: "commandSubstitution" | "processSubstitution" }
	>,
): ChildCursor | null {
	return one(node.body);
}

function noChildren(): ChildCursor | null {
	return null;
}

const children: Visitors<ChildCursor | null> = {
	file: (node) => many(one(node.body), one(node.source.eof)),
	list: (node) => fromArray(node.items),
	listItem: (node) => many(one(node.sublist), one(node.terminator)),
	sublist: (node) =>
		many(
			one(node.first),
			pairs({
				items: node.rest,
				select: (item) => [item.operator, item.pipeline],
			}),
		),
	pipeline: (node) =>
		many(
			one(node.prefix.timing),
			one(node.prefix.modifier),
			one(node.first),
			pairs({
				items: node.rest,
				select: (item) => [item.operator, item.command],
			}),
		),
	simpleCommand: (node) =>
		many(
			fromArray(node.prefix.precommandModifiers),
			fromArray(node.prefix.prefixAssignments),
			one(node.invocation.commandName),
			fromArray(node.invocation.arguments),
			fromArray(node.invocation.redirects),
		),
	functionDefinition: (node) =>
		many(
			fromArray(node.header.options),
			fromArray(node.header.names),
			one(node.body),
			fromArray(node.postBodyRedirects),
		),
	groupCommand: (node) =>
		many(
			one(node.body),
			one(node.block.always),
			fromArray(node.postBodyRedirects),
		),
	alwaysClause: (node) => one(node.body),
	subshellCommand: (node) =>
		many(one(node.body), fromArray(node.postBodyRedirects)),
	ifCommand: (node) =>
		many(
			fromArray(node.branches),
			one(node.elseBody),
			fromArray(node.syntax.postBodyRedirects),
		),
	ifBranch: (node) => many(one(node.condition), one(node.body)),
	whileCommand: conditionLoopChildren,
	untilCommand: conditionLoopChildren,
	forCommand: iterationChildren,
	selectCommand: iterationChildren,
	foreachCommand: iterationChildren,
	repeatCommand: (node) =>
		many(
			one(node.count),
			one(node.body),
			fromArray(node.syntax.postBodyRedirects),
		),
	caseCommand: (node) =>
		many(
			one(node.subject),
			fromArray(node.arms),
			fromArray(node.syntax.postBodyRedirects),
		),
	caseArm: (node) => many(fromArray(node.patterns), one(node.body)),
	opaqueCommand: (node) => fromArray(node.postBodyRedirects),
	precommandModifier: (node) => fromArray(node.options),
	commandName: (node) => one(node.word),
	option: (node) => one(node.value),
	assign: (node) =>
		many(one(node.target.name), one(node.target.subscript), one(node.value)),
	variableValue: (node) => one(node.value),
	word: (node) => fromArray(node.parts),
	variableReference: (node) => one(node.name),
	commandSubstitution: substitutionChildren,
	processSubstitution: substitutionChildren,
	redirect: (node) => many(one(node.target), one(node.hereDocument)),
	hereDocument: noChildren,
	docBlock: noChildren,
	comment: noChildren,
	eof: noChildren,
	unknown: noChildren,
	logicalOperator: noChildren,
	pipelineOperator: noChildren,
	pipelineModifier: noChildren,
	pipelineTiming: noChildren,
	terminator: noChildren,
	variableName: noChildren,
	stringLiteral: noChildren,
	parameterExpansion: noChildren,
	arithmeticExpansion: noChildren,
};
