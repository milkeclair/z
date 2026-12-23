import type { CodeProgram } from "../../embeddedCode";
import type { Span } from "../../serverCapability/semanticTokens";
import { again } from "../../util/again";
import { done } from "../../util/done";
import { loop } from "../../util/loop";
import { add } from "./add";
import { KEYWORD_PRIORITY } from "./kEYWORDpRIORITY";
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
