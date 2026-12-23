import { appendItems } from "../../../src/util/appendItems";
import { collectArray } from "../../../src/util/collectArray";
import { numberRange } from "../../../src/util/numberRange";
import type { AstNode, FileNode } from "../../../src/zshParser/ast";
import { foldAst } from "../../../src/zshParser/ast/traversal/foldAst";
import type {
	SourcePosition,
	SourceRange,
	Token,
} from "../../../src/zshParser/lexer";
import { partsRaw } from "./wordFixture";

export function astContractViolations({
	ast,
	tokens,
	source,
}: {
	readonly ast: FileNode;
	readonly tokens: readonly Token[];
	readonly source: string;
}): readonly string[] {
	const validRange = rangeValidator(source);
	const comments = new Map(
		ast.comments.map((comment) => [comment.range.start.offset, comment]),
	);
	const initial = coverageIssues({
		ast,
		source,
		tokens,
		validRange,
		commentCount: comments.size,
	});

	return foldAst({
		root: ast,
		initial,
		reduce: ({ previous, node }) => ({
			traversal: previous.concat(
				nodeIssues({ node, source, validRange, comments }),
			),
		}),
		options: {
			includeRelated: true,
		},
	});
}

function rangeValidator(source: string) {
	const lines = [
		0,
		...numberRange({ start: 0, end: source.length })
			.filter(
				(index) =>
					source[index] === "\n" ||
					(source[index] === "\r" && source[index + 1] !== "\n"),
			)
			.map((index) => index + 1),
	];

	function validPosition(position: SourcePosition): boolean {
		if (
			!Number.isSafeInteger(position.offset) ||
			position.offset < 0 ||
			position.offset > source.length
		) {
			return false;
		}

		const upper = (low: number, high: number): number => {
			if (low >= high) {
				return low;
			}

			const middle = Math.floor((low + high) / 2);

			return lines[middle] <= position.offset
				? upper(middle + 1, high)
				: upper(low, middle);
		};
		const line = upper(0, lines.length) - 1;

		return (
			position.line === line &&
			position.character === position.offset - lines[line]
		);
	}

	function validRange(range: SourceRange): boolean {
		return (
			validPosition(range.start) &&
			validPosition(range.end) &&
			range.start.offset <= range.end.offset
		);
	}

	return validRange;
}

type CoverageInput = {
	readonly ast: FileNode;
	readonly source: string;
	readonly tokens: readonly Token[];
	readonly validRange: (range: SourceRange) => boolean;
	readonly commentCount: number;
};

function coverageIssues({
	ast,
	source,
	tokens,
	validRange,
	commentCount,
}: CoverageInput) {
	const coverage = tokens.reduce(
		(previous, token) => {
			const valid =
				validRange(token.range) &&
				token.range.start.offset === previous.cursor &&
				token.value ===
					source.slice(token.range.start.offset, token.range.end.offset);

			return {
				cursor: token.range.end.offset,
				issues: valid
					? previous.issues
					: appendItems(previous.issues, "tokenCoverage"),
			};
		},
		{ cursor: 0, issues: collectArray<string>() },
	);

	return coverage.issues.concat([
		...(coverage.cursor !== source.length || tokens.at(-1)?.kind !== "eof"
			? ["tokenCoverage"]
			: []),
		...(ast.range.start.offset !== 0 || ast.range.end.offset !== source.length
			? ["fileRange"]
			: []),
		...(ast.source.eof.range.start.offset !== source.length ||
		ast.source.eof.range.end.offset !== source.length
			? ["eofRange"]
			: []),
		...(commentCount !== ast.comments.length ? ["duplicateComment"] : []),
	]);
}

function wordIssues(node: import("../../../src/zshParser/ast").WordNode) {
	const coverage = node.parts.reduce(
		(previous, part) => ({
			offset: part.range.end.offset,
			issues:
				part.range.start.offset === previous.offset
					? previous.issues
					: appendItems(previous.issues, "wordPartCoverage"),
		}),
		{ offset: node.range.start.offset, issues: collectArray<string>() },
	);

	return [
		...(partsRaw(node.parts) !== node.raw ? ["wordParts"] : []),
		...coverage.issues,
		...(coverage.offset !== node.range.end.offset ? ["wordPartCoverage"] : []),
	];
}

function nodeIssues({
	node,
	source,
	validRange,
	comments,
}: {
	readonly node: AstNode;
	readonly source: string;
	readonly validRange: (range: SourceRange) => boolean;
	readonly comments: ReadonlyMap<number, AstNode>;
}): readonly string[] {
	const syntax = "syntax" in node ? node.syntax : node;
	const basic = [
		...(!validRange(node.range) ? ["nodeRange:" + node.kind] : []),
		...(node.kind === "unknown" ? ["unknown"] : []),
		...("raw" in syntax &&
		syntax.raw !== source.slice(node.range.start.offset, node.range.end.offset)
			? ["rawRange:" + node.kind]
			: []),
		...(node.kind === "stringLiteral" &&
		node.value !== source.slice(node.range.start.offset, node.range.end.offset)
			? ["literalRange"]
			: []),
	];
	const word = node.kind === "word" ? wordIssues(node) : [];
	const docs =
		node.kind === "functionDefinition" && node.header.leadingDoc
			? node.header.leadingDoc.comments
					.filter(
						(comment) => comments.get(comment.range.start.offset) !== comment,
					)
					.map(() => "commentIdentity")
			: [];

	const semantic =
		node.kind === "simpleCommand" &&
		node.semantic.role === "source" &&
		node.semantic.source.target !== (node.invocation.arguments[0] ?? null)
			? ["sourceIdentity"]
			: [];

	return [...basic, ...word, ...docs, ...semantic];
}
