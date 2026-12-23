import type { CodeProgram } from "../../embeddedCode";
import { codeRanges } from "../../embeddedCode/codeRanges";
import { textPosition } from "../../embeddedCode/textPosition";
import type { Span, TokenType } from "../../serverCapability/semanticTokens";
import { again } from "../../util/again";
import { appendItems } from "../../util/appendItems";
import { collectArray } from "../../util/collectArray";
import { done } from "../../util/done";
import { loop } from "../../util/loop";
import type { AstNode } from "../../zshParser/ast";
import { foldAst } from "../../zshParser/ast/traversal/foldAst";
import type { SourceRange } from "../../zshParser/lexer";

const DEPTH_PRIORITY = 100;

const SCAN_MULTIPLIER = 8;

const COMMENT_PRIORITY = 50;

const KEYWORD_PRIORITY = 20;

const keywords: ReadonlySet<string> = new Set([
	"if",
	"then",
	"else",
	"elif",
	"fi",
	"for",
	"select",
	"foreach",
	"repeat",
	"while",
	"until",
	"do",
	"done",
	"case",
	"in",
	"esac",
	"function",
	"time",
	"coproc",
	"end",
]);

type Progress = {
	readonly spans: ReadonlyArray<Span>;
	readonly words: ReadonlyArray<SourceRange>;
	readonly remaining: number;
};

type AddInput = {
	readonly progress: Progress;
	readonly range: SourceRange;
	readonly type: TokenType;
	readonly priority: number;
	readonly program: CodeProgram;
	readonly maxSpans: number;
};

function add({
	progress,
	range,
	type,
	priority,
	program,
	maxSpans,
}: AddInput): Progress {
	if (progress.remaining <= 0 || progress.spans.length >= maxSpans) {
		return progress;
	}

	const length = Math.min(
		range.end.offset - range.start.offset,
		progress.remaining,
	);
	const bounded =
		length < range.end.offset - range.start.offset
			? {
					...range,
					end: textPosition(
						program.sourceText.lineStarts,
						range.start.offset + length,
					),
				}
			: range;
	const physical = codeRanges({
		source: program.mapping.source,
		range: bounded,
		maxRanges: maxSpans - progress.spans.length,
	})
		.filter((range) => range.end.offset > range.start.offset)
		.map(
			(range): Span => ({
				start: range.start.offset,
				end: range.end.offset,
				type,
				priority: program.nesting.depth * DEPTH_PRIORITY + priority,
			}),
		);

	return {
		...progress,
		remaining: progress.remaining - length,
		spans: progress.spans.concat(physical),
	};
}

function classify({
	progress,
	node,
	program,
	maxSpans,
}: {
	readonly progress: Progress;
	readonly node: AstNode;
	readonly program: CodeProgram;
	readonly maxSpans: number;
}): Progress {
	if (node.kind === "word") {
		const number =
			node.raw.length > 0 &&
			[...node.raw].every((char) => char >= "0" && char <= "9");

		return add({
			progress: { ...progress, words: appendItems(progress.words, node.range) },
			range: node.range,
			type: node.quoting.quoted ? "string" : number ? "number" : "parameter",
			priority: 10,
			program,
			maxSpans,
		});
	}

	if (node.kind === "commandName") {
		return add({
			progress,
			range: node.range,
			type: "function",
			priority: 30,
			program,
			maxSpans,
		});
	}

	if (node.kind === "functionDefinition") {
		return node.header.names.reduce(
			(current, name) =>
				add({
					progress: current,
					range: name.range,
					type: "function",
					priority: 30,
					program,
					maxSpans,
				}),
			progress,
		);
	}

	if (
		node.kind === "variableReference" ||
		node.kind === "parameterExpansion" ||
		node.kind === "variableName"
	) {
		return add({
			progress,
			range: node.range,
			type: "variable",
			priority: 40,
			program,
			maxSpans,
		});
	}

	return node.kind === "precommandModifier" ||
		node.kind === "pipelineModifier" ||
		node.kind === "pipelineTiming"
		? add({
				progress,
				range: node.range,
				type: "keyword",
				priority: 20,
				program,
				maxSpans,
			})
		: progress;
}

function keywordRanges(node: AstNode): readonly (SourceRange | null)[] {
	if ("syntax" in node) {
		return [node.syntax.keyword, node.syntax.close];
	}
	if (node.kind === "ifBranch") {
		return [node.keywords.keyword, node.keywords.thenKeyword];
	}
	return node.kind === "alwaysClause" ? [node.keyword] : [];
}

function syntaxSpans(program: CodeProgram, maxSpans: number): Progress {
	const initial = {
		spans: collectArray<Span>(),
		words: collectArray<SourceRange>(),
		remaining: program.sourceText.content.length * SCAN_MULTIPLIER,
	};
	return foldAst<Progress>({
		root: program.scope.file.syntax.ast,
		initial,
		reduce: ({ previous: progress, node }) => {
			const classified = classify({ progress, node, program, maxSpans });
			const traversal = keywordRanges(node).reduce<Progress>(
				(current, range) =>
					range
						? add({
								progress: current,
								range,
								type: "keyword",
								priority: KEYWORD_PRIORITY,
								program,
								maxSpans,
							})
						: current,
				classified,
			);
			return { traversal };
		},
	});
}

function tokenSpans({
	program,
	syntax,
	maxSpans,
}: {
	readonly program: CodeProgram;
	readonly syntax: Progress;
	readonly maxSpans: number;
}): readonly Span[] {
	const sortedWords = syntax.words.toSorted(
		(left, right) => left.start.offset - right.start.offset,
	);
	const result = program.scope.file.syntax.tokens.reduce(
		(previous, token) => {
			const covered = loop(
				{ index: previous.wordIndex, end: previous.coveredEnd },
				(current) =>
					current.index < sortedWords.length &&
					sortedWords[current.index].start.offset <= token.range.start.offset
						? again({
								index: current.index + 1,
								end: Math.max(
									current.end,
									sortedWords[current.index].end.offset,
								),
							})
						: done(current),
			);
			const type =
				token.kind === "operator"
					? "operator"
					: token.kind === "comment"
						? "comment"
						: token.kind === "word" &&
								!token.metadata.quoted &&
								keywords.has(token.value) &&
								covered.end < token.range.end.offset
							? "keyword"
							: null;

			return {
				wordIndex: covered.index,
				coveredEnd: covered.end,
				rendering: type
					? add({
							progress: previous.rendering,
							range: token.range,
							type,
							priority:
								type === "comment"
									? COMMENT_PRIORITY
									: type === "operator"
										? 10
										: KEYWORD_PRIORITY,
							program,
							maxSpans,
						})
					: previous.rendering,
			};
		},
		{ wordIndex: 0, coveredEnd: -1, rendering: syntax },
	);

	return result.rendering.spans;
}

/** 内側のASTに従って分類し、物理的に連続する元文書の範囲へ戻す。 */
export function programSpans(
	program: CodeProgram,
	maxSpans: number,
): readonly Span[] {
	const syntax = syntaxSpans(program, maxSpans);

	if (syntax.remaining <= 0 || syntax.spans.length >= maxSpans) {
		return syntax.spans;
	}

	return tokenSpans({ program, syntax, maxSpans });
}
