import type {
	AstNode,
	CommentNode,
	DocBlockNode,
	FileNode,
	FunctionDefinitionNode,
} from "..";
import { closestSyntaxFrame } from "./closestSyntaxFrame";
import { commentAt } from "./commentAt";
import { contains } from "./contains";
import type { TraversalFrame } from "./foldAst";

export type DocContext = {
	readonly docBlock: DocBlockNode;
	readonly target: FunctionDefinitionNode;
};

export type QueryContext = {
	readonly file: FileNode;
	readonly documentationByOffset: ReadonlyMap<number, DocContext>;
};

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

export type PositionScore = {
	readonly owned: boolean;
	readonly start: number;
	readonly end: number;
};

export type PositionFrame = TraversalFrame & {
	readonly parent: PositionFrame | null;
	readonly score: PositionScore;
};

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
