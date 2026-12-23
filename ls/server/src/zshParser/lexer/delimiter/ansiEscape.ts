import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { numberRange } from "../../../util/numberRange";
import type { Escape, EscapePrefix } from "./heredoc";

const META_MASK = 128;

const MAX_CODE_POINT = 0x10ffff;

const DELETE_CODE = 127;

const NAMED_ESCAPES: Readonly<Record<string, string>> = {
	a: "\x07",
	b: "\b",
	e: "\x1b",
	E: "\x1b",
	f: "\f",
	n: "\n",
	r: "\r",
	t: "\t",
	v: "\x0b",
};

function escapePrefix(raw: string, start: number): EscapePrefix {
	return loop<EscapePrefix, EscapePrefix>(
		{ index: start + 1, mask: 0, control: false, escapedCharacter: true },
		(scanState) => {
			const kind = raw[scanState.index];

			if ((kind !== "M" && kind !== "C") || raw[scanState.index + 1] !== "-") {
				return done(scanState);
			}

			const next = scanState.index + 2;
			const escapedCharacter = raw[next] === "\\";

			return again({
				index: next + (escapedCharacter ? 1 : 0),
				mask: kind === "M" ? META_MASK : scanState.mask,
				control: scanState.control || kind === "C",
				escapedCharacter,
			});
		},
	);
}

const ESCAPE_DIGITS: Readonly<Record<string, number>> = { x: 2, u: 4, U: 8 };
const OCTAL_WIDTH = 3;
const OCTAL_RADIX = 8;
const HEX_RADIX = 16;

function validScalar(code: number) {
	const firstSurrogate = 0xd800;
	const lastSurrogate = 0xdfff;

	return (
		code <= MAX_CODE_POINT && (code < firstSurrogate || code > lastSurrogate)
	);
}

function escapeValue(raw: string, prefix: EscapePrefix): Escape {
	const { index, escapedCharacter } = prefix;
	const char = raw[index] ?? "";
	const octal = char >= "0" && char <= "7";

	if (
		escapedCharacter &&
		(octal || char === "x" || char === "u" || char === "U")
	) {
		return numericEscape({ raw, index, char, octal });
	}

	return {
		value: escapedCharacter ? (NAMED_ESCAPES[char] ?? char) : char,
		end: index + 1,
		byte: false,
		valid: true,
	};
}

/** シェル展開を評価せず、ANSI引用内のエスケープを1つ復号する。 */
export function ansiEscape(raw: string, start: number): Escape {
	const prefix = escapePrefix(raw, start);
	const decoded = escapeValue(raw, prefix);

	if (!prefix.mask && !prefix.control) {
		return decoded;
	}

	const code = decoded.value.charCodeAt(0);
	const controlMask = 31;
	const controlCode =
		code === "?".charCodeAt(0) ? DELETE_CODE : code & controlMask;

	return {
		...decoded,
		value: String.fromCharCode(
			(prefix.control ? controlCode : code) | prefix.mask,
		),
		byte: true,
	};
}

function numericEscape({
	raw,
	index,
	char,
	octal,
}: {
	readonly raw: string;
	readonly index: number;
	readonly char: string;
	readonly octal: boolean;
}): Escape {
	const digits = octal ? "01234567" : "0123456789abcdef";
	const first = octal ? index : index + 1;
	const limit = octal ? OCTAL_WIDTH : ESCAPE_DIGITS[char];
	const boundary = Math.min(raw.length, first + limit);
	const end =
		numberRange({ start: first, end: boundary }).find(
			(cursor) => !digits.includes(raw[cursor].toLowerCase()),
		) ?? boundary;

	if (end > first) {
		const code = Number.parseInt(
			raw.slice(first, end),
			octal ? OCTAL_RADIX : HEX_RADIX,
		);
		const byte = octal || char === "x";

		return {
			end,
			byte,
			valid: byte || validScalar(code),
			value: String.fromCodePoint(
				byte ? code & 255 : Math.min(code, MAX_CODE_POINT),
			),
		};
	}

	return { value: "\0", byte: true, valid: true, end: index + 1 };
}
