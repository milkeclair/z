import { again, done, loop } from "../../../util/loop";
import { lowerBound } from "../../../util/search";
import { pushStack, type Stack } from "../../../util/stack";
import type {
	AstNode,
	CommandSubstitutionNode,
	CommentNode,
	DocBlockNode,
	FileNode,
	FunctionDefinitionNode,
	ProcessSubstitutionNode,
	RedirectNode,
} from "..";
import { syntaxChildCursor } from "./children";
import { findAll, type TraversalFrame } from "./walk";

type DocContext = {
	readonly docBlock: DocBlockNode;
	readonly target: FunctionDefinitionNode;
};

export type QueryContext = {
	readonly file: FileNode;
	readonly documentationByOffset: ReadonlyMap<number, DocContext>;
};

export function createQueryContext(
	file: FileNode,
	definitions?: readonly FunctionDefinitionNode[],
): QueryContext {
	const entries =
		file.comments.length === 0
			? []
			: (definitions ?? findAll(file, "functionDefinition")).flatMap(
					(target) => {
						const docBlock = target.header.leadingDoc;

						if (!docBlock) {
							return [];
						}

						const context: DocContext = { docBlock, target };

						return docBlock.comments.map(
							(comment): readonly [number, DocContext] => [
								comment.range.start.offset,
								context,
							],
						);
					},
				);

	return { file, documentationByOffset: new Map(entries) };
}

export function commentAt(file: FileNode, offset: number): CommentNode | null {
	if (!Number.isSafeInteger(offset)) {
		return null;
	}

	const index = lowerBound(
		file.comments.length,
		(index) => file.comments[index].range.end.offset <= offset,
	);
	const comment = file.comments[index];

	return comment && comment.range.start.offset <= offset ? comment : null;
}

export type AstLocation =
	| {
			readonly kind: "syntax";
			readonly node: AstNode;
			readonly path: readonly AstNode[];
	  }
	| {
			readonly kind: "comment";
			readonly node: CommentNode;
			readonly docBlock: DocBlockNode | null;
			readonly target: FunctionDefinitionNode | null;
	  };

type PositionScore = {
	readonly owned: boolean;
	readonly start: number;
	readonly end: number;
};

type PositionFrame = TraversalFrame & {
	readonly parent: PositionFrame | null;
	readonly score: PositionScore;
};

function contains(node: AstNode, offset: number): boolean {
	return node.range.start.offset <= offset && offset < node.range.end.offset;
}

function ownedSpan({
	start,
	end,
	offset,
}: {
	readonly start: number;
	readonly end: number;
	readonly offset: number;
}): PositionScore | null {
	return start <= offset && offset < end ? { owned: true, start, end } : null;
}

function mark(
	range: AstNode["range"] | null,
	offset: number,
): PositionScore | null {
	return range
		? ownedSpan({ start: range.start.offset, end: range.end.offset, offset })
		: null;
}

function redirectPositionScore({
	node,
	offset,
	fallback,
}: {
	readonly node: RedirectNode;
	readonly offset: number;
	readonly fallback: PositionScore;
}): PositionScore {
	const headerEnd =
		node.target?.range.end.offset ??
		node.range.start.offset + node.operator.length;

	return (
		ownedSpan({ start: node.range.start.offset, end: headerEnd, offset }) ??
		(node.hereDocument
			? ownedSpan({
					start: node.hereDocument.range.start.offset,
					end:
						node.hereDocument.close?.end.offset ??
						node.hereDocument.range.end.offset,
					offset,
				})
			: null) ??
		fallback
	);
}

function substitutionPositionScore({
	node,
	offset,
	fallback,
}: {
	readonly node: CommandSubstitutionNode | ProcessSubstitutionNode;
	readonly offset: number;
	readonly fallback: PositionScore;
}): PositionScore {
	const backtick = node.raw[0] === "`";
	const opening = ownedSpan({
		start: node.range.start.offset,
		end: node.range.start.offset + (backtick ? 1 : 2),
		offset,
	});
	const closed = node.raw.endsWith(backtick ? "`" : ")");

	return (
		opening ??
		(closed
			? ownedSpan({
					start: node.range.end.offset - 1,
					end: node.range.end.offset,
					offset,
				})
			: null) ??
		fallback
	);
}

function positionScore(node: AstNode, offset: number): PositionScore {
	const fallback: PositionScore = {
		owned: false,
		start: node.range.start.offset,
		end: node.range.end.offset,
	};

	switch (node.kind) {
		case "file":
		case "list":
		case "listItem":
		case "sublist":
		case "pipeline":
		case "simpleCommand":
		case "word":
		case "commandName":
		case "precommandModifier":
		case "option":
		case "assign":
		case "variableValue":
			return fallback;
		case "functionDefinition":
			return (
				mark(node.header.parentheses.open, offset) ??
				mark(node.header.parentheses.close, offset) ??
				fallback
			);
		case "groupCommand":
			return (
				mark(node.block.openBrace, offset) ??
				mark(node.block.closeBrace, offset) ??
				fallback
			);
		case "subshellCommand":
			return (
				mark(node.parentheses.openParen, offset) ??
				mark(node.parentheses.closeParen, offset) ??
				fallback
			);
		case "alwaysClause":
			return mark(node.keyword, offset) ?? fallback;
		case "ifBranch":
			return (
				mark(node.keywords.keyword, offset) ??
				mark(node.keywords.thenKeyword, offset) ??
				fallback
			);
		case "ifCommand":
		case "whileCommand":
		case "untilCommand":
		case "forCommand":
		case "selectCommand":
		case "foreachCommand":
		case "repeatCommand":
		case "caseCommand":
			return (
				mark(node.syntax.keyword, offset) ??
				mark(node.syntax.close, offset) ??
				fallback
			);
		case "caseArm":
			return mark(node.ending.terminator, offset) ?? fallback;
		case "opaqueCommand":
			return (
				ownedSpan({
					start: node.expression.open.start.offset,
					end: node.expression.close?.end.offset ?? node.range.end.offset,
					offset,
				}) ?? fallback
			);
		case "redirect":
			return redirectPositionScore({ node, offset, fallback });
		case "commandSubstitution":
		case "processSubstitution":
			return substitutionPositionScore({ node, offset, fallback });
		case "hereDocument":
		case "comment":
		case "docBlock":
		case "eof":
		case "unknown":
		case "logicalOperator":
		case "pipelineOperator":
		case "pipelineModifier":
		case "pipelineTiming":
		case "terminator":
		case "variableName":
		case "stringLiteral":
		case "variableReference":
		case "parameterExpansion":
		case "arithmeticExpansion":
			return { ...fallback, owned: true };
	}

	const exhaustive: never = node;

	return exhaustive;
}

function betterPosition(
	candidate: PositionFrame,
	best: PositionFrame,
): boolean {
	if (candidate.score.owned !== best.score.owned) {
		return candidate.score.owned;
	}

	if (!candidate.score.owned && candidate.score.start !== best.score.start) {
		return candidate.score.start > best.score.start;
	}

	const width = candidate.score.end - candidate.score.start;
	const previousWidth = best.score.end - best.score.start;

	return (
		width < previousWidth ||
		(width === previousWidth && candidate.depth > best.depth)
	);
}

function childPositionFrame({
	parent,
	node,
	offset,
}: {
	readonly parent: PositionFrame;
	readonly node: AstNode;
	readonly offset: number;
}): PositionFrame {
	const score = positionScore(node, offset);
	const inherited =
		!score.owned &&
		parent.score.owned &&
		score.start === parent.score.start &&
		score.end === parent.score.end;
	const child: PositionFrame = {
		node: node,
		children: syntaxChildCursor(node),
		depth: parent.depth + 1,
		parent,
		score: inherited ? { ...score, owned: true } : score,
	};

	return child;
}

function closestSyntaxFrame(file: FileNode, offset: number): PositionFrame {
	const first: PositionFrame = {
		node: file,
		children: syntaxChildCursor(file),
		depth: 0,
		parent: null,
		score: positionScore(file, offset),
	};
	const initial: {
		readonly stack: Stack<PositionFrame> | null;
		readonly best: PositionFrame;
	} = {
		stack: pushStack(first),
		best: first,
	};
	const best = loop<typeof initial, PositionFrame>(initial, (progress) => {
		const stack = progress.stack;

		if (!stack) {
			return done(progress.best);
		}

		const parent = stack.value;
		const candidate = parent.children;

		if (!candidate) {
			return again({ ...progress, stack: stack.next });
		}

		const advanced = { ...parent, children: candidate.tail() };
		const remaining = pushStack(advanced, stack.next);

		if (!contains(candidate.node, offset)) {
			return again({ ...progress, stack: remaining });
		}

		const child = childPositionFrame({ parent, node: candidate.node, offset });

		return again({
			stack: pushStack(child, remaining),
			best: betterPosition(child, progress.best) ? child : progress.best,
		});
	});

	return best;
}

function* ancestors(frame: PositionFrame | null): Generator<AstNode> {
	const cursor = { current: frame };

	while (cursor.current) {
		yield cursor.current.node;
		cursor.current = cursor.current.parent;
	}
}

function syntaxPath(frame: PositionFrame): readonly AstNode[] {
	return Array.from(ancestors(frame)).toReversed();
}

export function locate(
	query: QueryContext,
	offset: number,
): AstLocation | null {
	const file = query.file;

	if (!Number.isSafeInteger(offset)) {
		return null;
	}

	if (offset < file.range.start.offset || offset > file.range.end.offset) {
		return null;
	}

	if (offset === file.source.eof.range.start.offset) {
		return {
			kind: "syntax",
			node: file.source.eof,
			path: [file, file.source.eof],
		};
	}

	const comment = commentAt(file, offset);

	if (comment) {
		const context = query.documentationByOffset.get(comment.range.start.offset);

		return {
			kind: "comment",
			node: comment,
			docBlock: context?.docBlock ?? null,
			target: context?.target ?? null,
		};
	}

	if (!contains(file, offset)) {
		return null;
	}

	const frame = closestSyntaxFrame(file, offset);

	return { kind: "syntax", node: frame.node, path: syntaxPath(frame) };
}
