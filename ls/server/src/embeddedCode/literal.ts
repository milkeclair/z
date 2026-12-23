import { again } from "../util/again";
import { produce } from "../util/collections";
import { done } from "../util/done";
import { loop } from "../util/loop";
import type { WordNode } from "../zshParser/ast";
import { doubleEscape } from "../zshParser/lexer/delimiter/doubleEscape";
import { emit } from "./emit";
import { flushBytes } from "./flushBytes";
import { readLiteralEscape } from "./readLiteralEscape";

export type SourceSpan = {
	readonly start: number;
	readonly end: number;
};

export type DecodedLiteral = {
	readonly text: string;
	readonly spans: readonly SourceSpan[];
	readonly end: number;
	readonly unterminated?: true;
};

type EncodedByte = {
	readonly value: number;
	readonly start: number;
	readonly end: number;
};

export type DecodeProgress = {
	readonly index: number;
	readonly quote: string;
	readonly text: string;
	readonly contentEnd: number;
	readonly buffers: {
		readonly spans: SourceSpan[];
		readonly bytes: EncodedByte[];
	};
};

type LiteralText = Omit<DecodedLiteral, "spans">;

function finishLiteral(
	stepState: DecodeProgress,
	canBeUnterminated: boolean,
): LiteralText | null {
	if (stepState.quote && !canBeUnterminated) {
		return null;
	}

	const flushed = flushBytes(stepState);

	if (!flushed || flushed.text.includes("\0") || !flushed.text.isWellFormed()) {
		return null;
	}

	return {
		text: flushed.text,
		end: flushed.contentEnd,
		...(stepState.quote ? { unterminated: true } : {}),
	};
}

function readLiteralBackslash(
	raw: string,
	current: DecodeProgress,
): DecodeProgress | null {
	const { index, quote } = current;
	const char = raw[index];
	const next = raw[index + 1];

	if (next === undefined) {
		return null;
	}

	if (!quote || doubleEscape(next)) {
		if (next === "\n") {
			return { ...current, index: index + 2 };
		}

		if (next === "\r" && raw[index + 2] === "\n") {
			return { ...current, index: index + "\\\r\n".length };
		}

		return {
			...emit({ stepState: current, text: next, start: index, end: index + 2 }),
			index: index + 2,
		};
	}

	return {
		...emit({ stepState: current, text: char, start: index, end: index + 1 }),
		index: index + 1,
	};
}

function readLiteralCharacter(
	raw: string,
	stepState: DecodeProgress,
): DecodeProgress | null {
	const { index, quote } = stepState;
	const char = raw[index];

	if (!quote && char === "$" && raw[index + 1] === "'") {
		const current = flushBytes(stepState);

		return current
			? { ...current, index: index + 2, quote: "ansi", contentEnd: index + 2 }
			: null;
	}

	if (quote === "ansi" && char === "\\") {
		return readLiteralEscape(raw, stepState);
	}

	const current = flushBytes(stepState);

	if (!current) {
		return null;
	}

	if (char === "\\" && quote !== "'") {
		return readLiteralBackslash(raw, current);
	}

	return readText(current, char);
}

/** UTF-16の各単位に対応する物理的な範囲を保ち、静的なシェルの引用を取り除く。 */
export function decodeLiteral(
	word: Pick<WordNode, "parts" | "raw">,
	canBeUnterminated = false,
): DecodedLiteral | null {
	if (word.parts.some((part) => part.kind !== "stringLiteral")) {
		return null;
	}

	const raw = word.raw;
	const buffers = produce<{
		readonly spans: readonly SourceSpan[];
		readonly bytes: readonly EncodedByte[];
		readonly literal: LiteralText | null;
	}>({ spans: [], bytes: [], literal: null }, (draft) => {
		const initial: DecodeProgress = {
			index: 0,
			quote: "",
			text: "",
			contentEnd: 0,
			buffers: { spans: draft.spans, bytes: draft.bytes },
		};

		draft.literal = loop<DecodeProgress, LiteralText | null>(
			initial,
			(stepState) => {
				if (stepState.index >= raw.length) {
					return done(finishLiteral(stepState, canBeUnterminated));
				}

				const next = readLiteralCharacter(raw, stepState);

				return next ? again(next) : done(null);
			},
		);
	});

	return buffers.literal && { ...buffers.literal, spans: buffers.spans };
}

function readText(current: DecodeProgress, char: string): DecodeProgress {
	const { quote, index } = current;

	if (quote && char === (quote === "ansi" ? "'" : quote)) {
		return { ...current, index: index + 1, quote: "", contentEnd: index };
	}

	if (!quote && (char === "'" || char === '"')) {
		return { ...current, index: index + 1, quote: char, contentEnd: index + 1 };
	}

	return {
		...emit({ stepState: current, text: char, start: index, end: index + 1 }),
		index: index + 1,
	};
}
