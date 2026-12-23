import type { TextDocument } from "vscode-languageserver-textdocument";
import type { CodeProgram } from "../embeddedCode";
import type { Span } from "../serverCapability/semanticTokens";
import { again } from "../util/again";
import { collectArray } from "../util/collectArray";
import { done } from "../util/done";
import { loop } from "../util/loop";
import { disjoint } from "./semanticTokens/disjoint";
import { encodeSpans } from "./semanticTokens/encode";
import { MAX_HIGHLIGHT_SPANS } from "./semanticTokens/maxHighlightSpans";
import { programSpans } from "./semanticTokens/spans";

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
