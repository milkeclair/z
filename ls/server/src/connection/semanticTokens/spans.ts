import type { CodeProgram } from "../../embeddedCode";
import type { Span, TokenType } from "../../serverCapability/semanticTokens";
import { collectArray } from "../../util/collectArray";
import type { AstNode } from "../../zshParser/ast";
import { foldAst } from "../../zshParser/ast/traversal/foldAst";
import type { SourceRange } from "../../zshParser/lexer";
import { add } from "./add";
import { classify } from "./classify";
import { KEYWORD_PRIORITY } from "./keywordPriority";
import { tokenSpans } from "./tokenSpans";

const SCAN_MULTIPLIER = 8;

export type Progress = {
	readonly spans: ReadonlyArray<Span>;
	readonly words: ReadonlyArray<SourceRange>;
	readonly remaining: number;
};

export type AddInput = {
	readonly progress: Progress;
	readonly range: SourceRange;
	readonly style: { readonly type: TokenType; readonly priority: number };
	readonly program: CodeProgram;
	readonly maxSpans: number;
};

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
								style: { type: "keyword", priority: KEYWORD_PRIORITY },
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
