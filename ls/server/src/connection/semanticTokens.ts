import type { CodeProgram } from "../embeddedCode";
import { collectArray } from "../util/collections";
import { again, done, loop } from "../util/loop";
import type { TextDocument } from "../vscode_type";
import { disjoint } from "./semanticTokens/disjoint";
import { encodeSpans } from "./semanticTokens/encode";
import { programSpans } from "./semanticTokens/spans";
import { MAX_HIGHLIGHT_SPANS, type Span } from "./semanticTokens/types";

export { codeTokenTypes } from "./semanticTokens/types";

/** 解析済みのコード引数だけを色分けし、標準semantic token形式へ変換する。 */
export function zSemanticTokens({
	document,
	programs,
}: {
	readonly document: TextDocument;
	readonly programs: readonly CodeProgram[];
}): {
	readonly data: readonly number[];
} {
	const initial = { index: 0, spans: collectArray<Span>() };
	const spans = loop<typeof initial, readonly Span[]>(initial, (progress) => {
		const program = programs[progress.index];

		if (!program || progress.spans.length >= MAX_HIGHLIGHT_SPANS) {
			return done(progress.spans);
		}

		return again({
			index: progress.index + 1,
			spans: progress.spans.concat(
				programSpans(program, MAX_HIGHLIGHT_SPANS - progress.spans.length),
			),
		});
	});

	return { data: encodeSpans(document, disjoint(spans)) };
}
