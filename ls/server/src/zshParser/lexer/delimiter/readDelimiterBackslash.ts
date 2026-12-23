import { doubleEscape } from "./doubleEscape";
import type { DelimiterProgress } from "./heredoc";

export function readDelimiterBackslash(
	raw: string,
	current: DelimiterProgress,
): DelimiterProgress {
	const { index, quote } = current;
	const char = raw[index];
	const next = raw[index + 1] ?? "";

	if (!quote || doubleEscape(next)) {
		const continuation =
			next === "\n" || (next === "\r" && raw[index + 2] === "\n");

		return {
			...current,
			index:
				index +
				(next === "\r" && raw[index + 2] === "\n"
					? "\\\r\n".length
					: "\\\n".length),
			delimiter: current.delimiter + (continuation ? "" : next),
			quoted: continuation ? current.quoted : true,
		};
	}

	return {
		...current,
		index: index + 1,
		delimiter: current.delimiter + char,
		quoted: true,
	};
}
