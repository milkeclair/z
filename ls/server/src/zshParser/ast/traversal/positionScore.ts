import type { AstNode } from "..";
import { ownedSpan } from "./ownedSpan";
import type { PositionScore } from "./query";
import { redirectPositionScore } from "./redirectPositionScore";
import { substitutionPositionScore } from "./substitutionPositionScore";
import { type Visitors, visitNode } from "./visitNode";

function mark(
	range: AstNode["range"] | null,
	offset: number,
): PositionScore | null {
	return range
		? ownedSpan({ start: range.start.offset, end: range.end.offset, offset })
		: null;
}

export function positionScore(node: AstNode, offset: number): PositionScore {
	const fallback: PositionScore = {
		owned: false,
		start: node.range.start.offset,
		end: node.range.end.offset,
	};

	return visitNode({ node, visitors: scores, context: { offset, fallback } });
}

type ScoreContext = {
	readonly offset: number;
	readonly fallback: PositionScore;
};

function containerScore(
	_node: AstNode,
	{ fallback }: ScoreContext,
): PositionScore {
	return fallback;
}

function compoundScore(
	node: Extract<
		AstNode,
		{
			kind:
				| "ifCommand"
				| "whileCommand"
				| "untilCommand"
				| "forCommand"
				| "selectCommand"
				| "foreachCommand"
				| "repeatCommand"
				| "caseCommand";
		}
	>,
	{ offset, fallback }: ScoreContext,
): PositionScore {
	return (
		mark(node.syntax.keyword, offset) ??
		mark(node.syntax.close, offset) ??
		fallback
	);
}

function substitutionScore(
	node: Extract<
		AstNode,
		{ kind: "commandSubstitution" | "processSubstitution" }
	>,
	{ offset, fallback }: ScoreContext,
): PositionScore {
	return substitutionPositionScore({ node, offset, fallback });
}

function leafScore(_node: AstNode, { fallback }: ScoreContext): PositionScore {
	return { ...fallback, owned: true };
}

const scores: Visitors<PositionScore, ScoreContext> = {
	file: containerScore,
	list: containerScore,
	listItem: containerScore,
	sublist: containerScore,
	pipeline: containerScore,
	simpleCommand: containerScore,
	word: containerScore,
	commandName: containerScore,
	precommandModifier: containerScore,
	option: containerScore,
	assign: containerScore,
	variableValue: containerScore,
	functionDefinition: (node, { offset, fallback }) =>
		mark(node.header.parentheses.open, offset) ??
		mark(node.header.parentheses.close, offset) ??
		fallback,
	groupCommand: (node, { offset, fallback }) =>
		mark(node.block.openBrace, offset) ??
		mark(node.block.closeBrace, offset) ??
		fallback,
	subshellCommand: (node, { offset, fallback }) =>
		mark(node.parentheses.openParen, offset) ??
		mark(node.parentheses.closeParen, offset) ??
		fallback,
	alwaysClause: (node, { offset, fallback }) =>
		mark(node.keyword, offset) ?? fallback,
	ifBranch: (node, { offset, fallback }) =>
		mark(node.keywords.keyword, offset) ??
		mark(node.keywords.thenKeyword, offset) ??
		fallback,
	ifCommand: compoundScore,
	whileCommand: compoundScore,
	untilCommand: compoundScore,
	forCommand: compoundScore,
	selectCommand: compoundScore,
	foreachCommand: compoundScore,
	repeatCommand: compoundScore,
	caseCommand: compoundScore,
	caseArm: (node, { offset, fallback }) =>
		mark(node.ending.terminator, offset) ?? fallback,
	opaqueCommand: (node, { offset, fallback }) =>
		ownedSpan({
			start: node.expression.open.start.offset,
			end: node.expression.close?.end.offset ?? node.range.end.offset,
			offset,
		}) ?? fallback,
	redirect: (node, { offset, fallback }) =>
		redirectPositionScore({ node, offset, fallback }),
	commandSubstitution: substitutionScore,
	processSubstitution: substitutionScore,
	hereDocument: leafScore,
	comment: leafScore,
	docBlock: leafScore,
	eof: leafScore,
	unknown: leafScore,
	logicalOperator: leafScore,
	pipelineOperator: leafScore,
	pipelineModifier: leafScore,
	pipelineTiming: leafScore,
	terminator: leafScore,
	variableName: leafScore,
	stringLiteral: leafScore,
	variableReference: leafScore,
	parameterExpansion: leafScore,
	arithmeticExpansion: leafScore,
};
