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

function escapeValue(raw: string, prefix: EscapePrefix): Escape {
	const { index, escapedCharacter } = prefix;
	const char = raw[index] ?? "";
	const octal = char >= "0" && char <= "7";

	if (
		escapedCharacter &&
		(octal || char === "x" || char === "u" || char === "U")
	) {
		const digits = octal ? "01234567" : "0123456789abcdef";
		const first = octal ? index : index + 1;
		const limit = octal ? 3 : char === "x" ? 2 : char === "u" ? 4 : 8;
		const boundary = Math.min(raw.length, first + limit);
		const end =
			numberRange({ start: first, end: boundary }).find(
				(cursor) => !digits.includes(raw[cursor].toLowerCase()),
			) ?? boundary;

		if (end > first) {
			const code = Number.parseInt(raw.slice(first, end), octal ? 8 : 16);
			const byte = octal || char === "x";

			return {
				end,
				byte,
				valid:
					byte || (code <= MAX_CODE_POINT && (code < 0xd800 || code > 0xdfff)),
				value: String.fromCodePoint(
					byte ? code & 255 : Math.min(code, MAX_CODE_POINT),
				),
			};
		}

		return { value: "\0", byte: true, valid: true, end: index + 1 };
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

	return {
		...decoded,
		value: String.fromCharCode(
			(prefix.control ? (code === 63 ? DELETE_CODE : code & 31) : code) |
				prefix.mask,
		),
		byte: true,
	};
}
