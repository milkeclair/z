import type { CodeProgram } from "../../embeddedCode";
import type { Span } from "../../serverCapability/semanticTokens";
import { again } from "../../util/again";
import { done } from "../../util/done";
import { loop } from "../../util/loop";
import { add } from "./add";
import { KEYWORD_PRIORITY } from "./keywordPriority";
import type { Progress } from "./spans";

const COMMENT_PRIORITY = 50;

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

const priorities = {
	comment: COMMENT_PRIORITY,
	operator: 10,
	keyword: KEYWORD_PRIORITY,
};

function tokenType(
	token: Pick<
		import("../../zshParser/lexer").Token,
		"kind" | "metadata" | "value" | "range"
	>,
	coveredEnd: number,
) {
	if (token.kind === "operator" || token.kind === "comment") {
		return token.kind;
	}

	if (
		token.kind === "word" &&
		!token.metadata.quoted &&
		keywords.has(token.value) &&
		coveredEnd < token.range.end.offset
	) {
		return "keyword";
	}

	return null;
}

export function tokenSpans({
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
			const type = tokenType(token, covered.end);

			return {
				wordIndex: covered.index,
				coveredEnd: covered.end,
				rendering: type
					? add({
							progress: previous.rendering,
							range: token.range,
							style: { type, priority: priorities[type] },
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
