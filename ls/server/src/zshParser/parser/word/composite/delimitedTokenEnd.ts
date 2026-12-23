import { again } from "../../../../util/again";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { Token } from "../../../lexer";
import { type DelimiterKind, delimitedEnd } from "../../../lexer/delimiter";

export function delimitedTokenEnd({
	tokens,
	index,
	kind,
}: {
	readonly tokens: readonly Token[];
	readonly index: number;
	readonly kind: DelimiterKind;
}): number | null {
	const text = tokens
		.slice(index)
		.map((token) => token.value)
		.join("");
	const end = delimitedEnd({ text, start: 0, kind });

	if (end === null) {
		return null;
	}

	const initial = { index, length: 0 };

	return loop<typeof initial, number | null>(initial, (current) => {
		const token = tokens[current.index];

		if (!token) {
			return done(null);
		}

		const length = current.length + token.value.length;

		return length >= end
			? done(current.index)
			: again({ index: current.index + 1, length });
	});
}
