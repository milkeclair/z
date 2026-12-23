import { ansiEscape } from "../zshParser/lexer/delimiter/ansiEscape";
import { emit } from "./emit";
import { flushBytes } from "./flushBytes";
import type { DecodeProgress } from "./literal";

export function readLiteralEscape(
	raw: string,
	stepState: DecodeProgress,
): DecodeProgress | null {
	const { index } = stepState;
	const escaped = ansiEscape(raw, index);

	if (!escaped.valid) {
		return null;
	}

	if (escaped.byte) {
		stepState.buffers.bytes.push({
			value: escaped.value.charCodeAt(0),
			start: index,
			end: escaped.end,
		});

		return { ...stepState, index: escaped.end };
	}

	const current = flushBytes(stepState);

	return current
		? {
				...emit({
					stepState: current,
					text: escaped.value,
					start: index,
					end: escaped.end,
				}),
				index: escaped.end,
			}
		: null;
}
