import { again } from "../../../util/again";
import { appendItems } from "../../../util/appendItems";
import { collectArray } from "../../../util/collectArray";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { ansiEscape } from "./ansiEscape";
import { doubleEscape } from "./doubleEscape";
import type { DelimiterProgress } from "./heredoc";

function flushDelimiter(scanState: DelimiterProgress): DelimiterProgress {
	if (scanState.bytes.length === 0) {
		return scanState;
	}

	// シェルの区切り語では、先頭のBOMも文字として照合される。
	const text = Buffer.from(scanState.bytes).toString("utf8");

	return {
		...scanState,
		delimiter: scanState.delimiter + text,
		bytes: collectArray(),
	};
}

function readDelimiterEscape(
	raw: string,
	scanState: DelimiterProgress,
): DelimiterProgress {
	const { index } = scanState;
	const escaped = ansiEscape(raw, index);

	if (escaped.byte) {
		return {
			...scanState,
			index: escaped.end,
			bytes: appendItems(scanState.bytes, escaped.value.charCodeAt(0)),
		};
	}

	const current = flushDelimiter(scanState);

	return {
		...current,
		index: escaped.end,
		delimiter: current.delimiter + escaped.value,
	};
}

function readDelimiterBackslash(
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

function readDelimiterCharacter({
	raw,
	commandEnd,
	scanState,
}: {
	readonly raw: string;
	readonly commandEnd: (start: number) => number | null;
	readonly scanState: DelimiterProgress;
}): DelimiterProgress {
	const { index, quote } = scanState;
	const char = raw[index];

	if (
		quote !== "'" &&
		quote !== "ansi" &&
		char === "$" &&
		raw[index + 1] === "("
	) {
		const end = commandEnd(index);

		if (end !== null) {
			const current = flushDelimiter(scanState);

			return {
				...current,
				index: end,
				delimiter: current.delimiter + raw.slice(index, end),
			};
		}
	}

	if (!quote && char === "$" && raw[index + 1] === "'") {
		return {
			...flushDelimiter(scanState),
			index: index + 2,
			quote: "ansi",
			quoted: true,
		};
	}

	if (quote === "ansi" && char === "\\") {
		return readDelimiterEscape(raw, scanState);
	}

	return readQuotedCharacter({ scanState, char, quote, raw, index });
}

/** 展開を文字列のまま保ち、ヒアドキュメントの終端名から引用を取り除く。 */
export function unquoteDelimiter({
	raw,
	stripTabs,
	commandEnd,
}: {
	readonly raw: string;
	readonly stripTabs: boolean;
	readonly commandEnd: (start: number) => number | null;
}): {
	readonly delimiter: string;
	readonly quoted: boolean;
} {
	const initial: DelimiterProgress = {
		index: 0,
		quote: "",
		delimiter: "",
		quoted: false,
		bytes: collectArray(),
	};
	const parsed = loop<DelimiterProgress, DelimiterProgress>(
		initial,
		(scanState) =>
			scanState.index >= raw.length
				? done(flushDelimiter(scanState))
				: again(readDelimiterCharacter({ raw, commandEnd, scanState })),
	);

	return {
		delimiter: stripTabs
			? parsed.delimiter.replace(/^\t+/, "")
			: parsed.delimiter,
		quoted: parsed.quoted,
	};
}

type QuotedCharacter = {
	readonly scanState: DelimiterProgress;
	readonly char: string;
	readonly quote: string;
	readonly raw: string;
	readonly index: number;
};

function readQuotedCharacter({
	scanState,
	char,
	quote,
	raw,
	index,
}: QuotedCharacter): DelimiterProgress {
	const current = flushDelimiter(scanState);

	if (char === "\\" && quote !== "'") {
		return readDelimiterBackslash(raw, current);
	}

	if (quote && char === (quote === "ansi" ? "'" : quote)) {
		return {
			...current,
			index: index + 1,
			quote: "",
			quoted: true,
			delimiter: current.delimiter + (quote[0] === "`" ? char : ""),
		};
	}

	if (!quote && (char === "'" || char === '"' || char[0] === "`")) {
		return {
			...current,
			index: index + 1,
			quote: char,
			quoted: true,
			delimiter: current.delimiter + (char[0] === "`" ? char : ""),
		};
	}

	return { ...current, index: index + 1, delimiter: current.delimiter + char };
}
