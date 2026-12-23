import type { TextDocument } from "vscode-languageserver-textdocument";
import {
	codeTokenTypes,
	type Span,
} from "../../serverCapability/semanticTokens";
import { again } from "../../util/again";
import { produce } from "../../util/collections";
import { done } from "../../util/done";
import { loop } from "../../util/loop";
import { MAX_HIGHLIGHT_SPANS } from "./maxHighlightSpans";

const TOKEN_WIDTH = 5;

type Encoded = {
	readonly lastLine: number;
	readonly lastCharacter: number;
};

type EncodeSpanInput = {
	readonly document: TextDocument;
	readonly content: string;
	readonly span: Span;
	readonly initial: Encoded;
	readonly encodedTokens: number[];
};

function encodeSpan({
	document,
	content,
	span,
	initial,
	encodedTokens,
}: EncodeSpanInput): Encoded {
	return loop<
		{
			readonly offset: number;
			readonly encoded: Encoded;
		},
		Encoded
	>({ offset: span.start, encoded: initial }, (progress) => {
		const { offset, encoded } = progress;

		if (offset >= span.end) {
			return done(encoded);
		}

		const start = document.positionAt(offset);
		const next = document.offsetAt({ line: start.line + 1, character: 0 });
		const end = loop(Math.min(span.end, next), (end) =>
			end > offset && (content[end - 1] === "\n" || content[end - 1] === "\r")
				? again(end - 1)
				: done(end),
		);

		if (end > offset) {
			encodedTokens.push(
				start.line - encoded.lastLine,
				start.line === encoded.lastLine
					? start.character - encoded.lastCharacter
					: start.character,
				end - offset,
				codeTokenTypes.indexOf(span.type),
				0,
			);
		}

		const result =
			end > offset
				? { lastLine: start.line, lastCharacter: start.character }
				: encoded;

		return encodedTokens.length >= MAX_HIGHLIGHT_SPANS * TOKEN_WIDTH ||
			next <= offset ||
			next >= span.end
			? done(result)
			: again({ offset: next, encoded: result });
	});
}

export function encodeSpans(
	document: TextDocument,
	spans: readonly Span[],
): readonly number[] {
	const content = document.getText();

	return produce<readonly number[]>([], (encodedTokens) => {
		const initial = { index: 0, encoded: { lastLine: 0, lastCharacter: 0 } };

		loop<typeof initial, void>(initial, (progress) => {
			const span = spans[progress.index];

			if (!span || encodedTokens.length >= MAX_HIGHLIGHT_SPANS * TOKEN_WIDTH) {
				return done(undefined);
			}

			return again({
				index: progress.index + 1,
				encoded: encodeSpan({
					document,
					content,
					span,
					initial: progress.encoded,
					encodedTokens,
				}),
			});
		});
	});
}
