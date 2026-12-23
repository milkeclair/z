import type { AstNode } from "..";
import { conditionLoopMapping } from "./conditionLoopMapping";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";
import { rebuildAssignment } from "./rebuildAssignment";
import { rebuildCaseCommand } from "./rebuildCaseCommand";
import { rebuildFunctionDefinition } from "./rebuildFunctionDefinition";
import { rebuildGroupCommand } from "./rebuildGroupCommand";
import { rebuildIfCommand } from "./rebuildIfCommand";
import { rebuildIteration } from "./rebuildIteration";
import { rebuildPipeline } from "./rebuildPipeline";
import { rebuildRedirect } from "./rebuildRedirect";
import { rebuildSimpleCommand } from "./rebuildSimpleCommand";
import { substitutionMapping } from "./substitutionMapping";
import { type Visitors, visitNode } from "./visitNode";

export function rebuildNode(node: AstNode, mapped: NodeMap): AstNode {
	return visitNode({ node, visitors: rebuilders, context: mapped });
}

function iterationMapping(
	node: Extract<
		AstNode,
		{ kind: "forCommand" | "selectCommand" | "foreachCommand" }
	>,
	mapped: NodeMap,
): AstNode {
	return rebuildIteration(node, mapped);
}

function leafMapping(node: AstNode): AstNode {
	return node;
}

const rebuilders: Visitors<AstNode, NodeMap> = {
	file: (node, mapped) => ({
		...node,
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
		source: {
			...node.source,
			eof: getMappedNode({ mapped, node: node.source.eof, kind: "eof" }),
		},
		comments: node.comments.map((comment) =>
			getMappedNode({ mapped, node: comment, kind: "comment" }),
		),
	}),
	list: (node, mapped) => ({
		...node,
		items: node.items.map((item) =>
			getMappedNode({ mapped, node: item, kind: "listItem" }),
		),
	}),
	listItem: (node, mapped) => ({
		...node,
		sublist: getMappedNode({
			mapped,
			node: node.sublist,
			kind: node.sublist.kind,
		}),
		terminator: node.terminator
			? getMappedNode({ mapped, node: node.terminator, kind: "terminator" })
			: null,
	}),
	sublist: (node, mapped) => ({
		...node,
		first: getMappedNode({ mapped, node: node.first, kind: "pipeline" }),
		rest: node.rest.map((continuation) => ({
			operator: getMappedNode({
				mapped,
				node: continuation.operator,
				kind: "logicalOperator",
			}),
			pipeline: getMappedNode({
				mapped,
				node: continuation.pipeline,
				kind: "pipeline",
			}),
		})),
	}),
	pipeline: (node, mapped) => rebuildPipeline(node, mapped),
	simpleCommand: (node, mapped) => rebuildSimpleCommand(node, mapped),
	functionDefinition: (node, mapped) => rebuildFunctionDefinition(node, mapped),
	groupCommand: (node, mapped) => rebuildGroupCommand(node, mapped),
	subshellCommand: (node, mapped) => ({
		...node,
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
		postBodyRedirects: node.postBodyRedirects.map((redirect) =>
			getMappedNode({ mapped, node: redirect, kind: "redirect" }),
		),
	}),
	alwaysClause: (node, mapped) => ({
		...node,
		body: getMappedNode({ mapped, node: node.body, kind: node.body.kind }),
	}),
	ifCommand: (node, mapped) => rebuildIfCommand(node, mapped),
	ifBranch: (node, mapped) => ({
		...node,
		condition: getMappedNode({
			mapped,
			node: node.condition,
			kind: "list",
		}),
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
	}),
	whileCommand: conditionLoopMapping,
	untilCommand: conditionLoopMapping,
	forCommand: iterationMapping,
	selectCommand: iterationMapping,
	foreachCommand: iterationMapping,
	repeatCommand: (node, mapped) => ({
		...node,
		count: node.count
			? getMappedNode({ mapped, node: node.count, kind: "word" })
			: null,
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
		syntax: {
			...node.syntax,
			postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	}),
	caseCommand: (node, mapped) => rebuildCaseCommand(node, mapped),
	caseArm: (node, mapped) => ({
		...node,
		patterns: node.patterns.map((word) =>
			getMappedNode({ mapped, node: word, kind: "word" }),
		),
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
	}),
	opaqueCommand: (node, mapped) => ({
		...node,
		postBodyRedirects: node.postBodyRedirects.map((redirect) =>
			getMappedNode({ mapped, node: redirect, kind: "redirect" }),
		),
	}),
	precommandModifier: (node, mapped) => ({
		...node,
		options: node.options.map((option) =>
			getMappedNode({ mapped, node: option, kind: "option" }),
		),
	}),
	commandName: (node, mapped) => ({
		...node,
		word: getMappedNode({ mapped, node: node.word, kind: "word" }),
	}),
	option: (node, mapped) => ({
		...node,
		value: node.value
			? getMappedNode({ mapped, node: node.value, kind: "word" })
			: null,
	}),
	assign: (node, mapped) => rebuildAssignment(node, mapped),
	variableValue: (node, mapped) => ({
		...node,
		value: getMappedNode({ mapped, node: node.value, kind: "word" }),
	}),
	word: (node, mapped) => ({
		...node,
		parts: node.parts.map((part) =>
			getMappedNode({ mapped, node: part, kind: part.kind }),
		),
	}),
	variableReference: (node, mapped) => ({
		...node,
		name: getMappedNode({ mapped, node: node.name, kind: "variableName" }),
	}),
	commandSubstitution: substitutionMapping,
	processSubstitution: substitutionMapping,
	redirect: (node, mapped) => rebuildRedirect(node, mapped),
	docBlock: (node, mapped) => ({
		...node,
		comments: node.comments.map((comment) =>
			getMappedNode({ mapped, node: comment, kind: "comment" }),
		),
	}),
	hereDocument: leafMapping,
	comment: leafMapping,
	eof: leafMapping,
	unknown: leafMapping,
	logicalOperator: leafMapping,
	pipelineOperator: leafMapping,
	pipelineModifier: leafMapping,
	pipelineTiming: leafMapping,
	terminator: leafMapping,
	variableName: leafMapping,
	stringLiteral: leafMapping,
	parameterExpansion: leafMapping,
	arithmeticExpansion: leafMapping,
};
