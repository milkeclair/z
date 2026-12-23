import { again } from "../util/again";
import { appendItems } from "../util/appendItems";
import { collectArray } from "../util/collectArray";
import { done } from "../util/done";
import { horizontalWhitespaceEnd } from "../util/horizontalWhitespaceEnd";
import { loop } from "../util/loop";
import { textWhileEnd } from "../util/text";
import type { CommentNode } from "../zshParser/ast";
import { rangeWithinText } from "../zshParser/parser/rangeWithinText";
import {
	commentPayload,
	type Directive,
	type DirectiveArgument,
	type HydrationOptions,
} from "./directive";

export function parseDirective(
	comment: CommentNode,
	options: HydrationOptions = {},
): Directive | null {
	const payload = commentPayload(comment);
	const namespace = (options.directiveNamespaces ?? ["zls"]).find((name) =>
		payload.text.startsWith(name + ":"),
	);

	if (!namespace) {
		return null;
	}

	const words = directiveWords({ payload, namespace, comment });

	return {
		kind: "directive",
		range: rangeWithinText({
			range: comment.range,
			text: comment.text,
			startOffset: payload.start,
			endOffset: comment.text.length,
		}),
		raw: comment.text.slice(payload.start),
		action: {
			namespace,
			command: words.at(0)?.value ?? null,
			arguments: words.slice(1).map(
				(word): DirectiveArgument => ({
					kind: "directiveArgument",
					raw: word.value,
					value: word.value,
					range: rangeWithinText({
						range: comment.range,
						text: comment.text,
						startOffset: word.start,
						endOffset: word.end,
					}),
				}),
			),
		},
	};
}

function directiveWords({
	payload,
	namespace,
	comment,
}: {
	readonly payload: { readonly text: string; readonly start: number };
	readonly namespace: string;
	readonly comment: CommentNode;
}) {
	type Word = {
		readonly value: string;
		readonly start: number;
		readonly end: number;
	};

	const words = loop<
		{
			readonly index: number;
			readonly words: ReadonlyArray<Word>;
		},
		ReadonlyArray<Word>
	>(
		{ index: payload.start + namespace.length + 1, words: collectArray() },
		(progress) => {
			const start = horizontalWhitespaceEnd(comment.text, progress.index);

			if (start >= comment.text.length) {
				return done(progress.words);
			}

			const end = textWhileEnd({
				text: comment.text,
				start,
				predicate: (char) => char !== " " && char !== "\t",
			});

			return again({
				index: end,
				words: appendItems(progress.words, {
					value: comment.text.slice(start, end),
					start,
					end,
				}),
			});
		},
	);

	return words;
}
