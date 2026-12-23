import { lowerBound } from "../util/search";
import type {
	AstNode,
	CommentNode,
	DocBlockNode,
	FileNode,
	FunctionDefinitionNode,
} from "../zshParser/ast";
import { findAll } from "../zshParser/ast/traversal/findAll";
import { mapAst } from "../zshParser/ast/traversal/map";
import type { ControlComment, HydrationOptions } from "./directive";
import {
	type FunctionDocumentation,
	parseFunctionDocumentation,
} from "./documentation";
import { isHydratedComment } from "./isHydratedComment";
import { parseDirective } from "./parseDirective";

export type HydratedDocBlock = DocBlockNode & {
	readonly hydration: FunctionDocumentation;
};

export type HydratedComment = CommentNode & {
	readonly hydration: ControlComment;
};

/** 変更時に新しい値を作り、コメントの参照を共有しながら、情報を付加した単一のASTを返す。 */
export function hydrateAst({
	ast,
	source,
	options = {},
	definitions = findAll({ root: ast, kind: "functionDefinition" }),
}: {
	readonly ast: FileNode;
	readonly source: string;
	readonly options?: HydrationOptions;
	readonly definitions?: readonly FunctionDefinitionNode[];
}): FileNode {
	const { documents, documentedFunctions, exampleComments } =
		documentationIndex({ definitions, source, options });

	if (
		documents.size === 0 &&
		!ast.comments.some(
			(comment) =>
				isHydratedComment(comment) || parseDirective(comment, options),
		)
	) {
		return ast;
	}

	// 先行コメントの位置ではなく、構文の範囲に含まれる関数定義の位置で絞り込む。
	const offsets = documentedFunctions
		.map(({ definition }) => definition.range.start.offset)
		.toSorted((left, right) => left - right);

	return mapAst({
		file: ast,
		transform: (node) =>
			hydrateNode({ node, documents, exampleComments, options }),
		shouldVisit: (node) => {
			if (node.kind !== "listItem") {
				return true;
			}

			const { start, end } = node.range;
			const first = lowerBound(
				offsets.length,
				(index) => offsets[index] < start.offset,
			);

			return first < offsets.length && offsets[first] < end.offset;
		},
	});
}

function documentationIndex({
	definitions,
	source,
	options,
}: {
	readonly definitions: readonly FunctionDefinitionNode[];
	readonly source: string;
	readonly options: HydrationOptions;
}) {
	const documentedFunctions = definitions.flatMap((definition) =>
		definition.header.leadingDoc
			? [{ definition, leadingDoc: definition.header.leadingDoc }]
			: [],
	);
	const parsed = documentedFunctions.map(({ leadingDoc }) => ({
		offset: leadingDoc.range.start.offset,
		...parseFunctionDocumentation({ block: leadingDoc, source, options }),
	}));
	const documents = new Map(
		parsed.map(({ offset, documentation }) => [offset, documentation]),
	);
	const exampleComments = new Set(
		parsed.flatMap(({ exampleComments }) => [...exampleComments]),
	);

	return { documents, documentedFunctions, exampleComments };
}

function hydrateNode({
	node,
	documents,
	exampleComments,
	options,
}: {
	readonly node: AstNode;
	readonly documents: ReadonlyMap<number, FunctionDocumentation>;
	readonly exampleComments: ReadonlySet<number>;
	readonly options: HydrationOptions;
}): AstNode {
	if (node.kind === "docBlock") {
		const original = documents.get(node.range.start.offset);

		if (original) {
			const hydrated: HydratedDocBlock = { ...node, hydration: original };

			return hydrated;
		}
	}

	if (node.kind !== "comment") {
		return node;
	}

	const directive = exampleComments.has(node.range.start.offset)
		? null
		: parseDirective(node, options);

	if (directive) {
		const hydrated: HydratedComment = {
			...node,
			hydration: { kind: "controlComment", directives: [directive] },
		};

		return hydrated;
	}

	if (isHydratedComment(node)) {
		const { hydration: _hydration, ...syntax } = node;

		return syntax;
	}

	return node;
}
