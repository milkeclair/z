import { isUtf8 } from "node:buffer";
import { emit } from "./emit";
import type { DecodeProgress } from "./literal";

export function flushBytes(stepState: DecodeProgress): DecodeProgress | null {
	if (stepState.buffers.bytes.length === 0) {
		return stepState;
	}

	try {
		const bytes = stepState.buffers.bytes;
		const encoded = Buffer.from(bytes.map((byte) => byte.value));

		if (!isUtf8(encoded)) {
			return null;
		}

		const text = encoded.toString("utf8");
		const decoded = [...text].reduce(
			(progress, char) => {
				const length = Buffer.byteLength(char, "utf8");
				const first = bytes[progress.offset];
				const last = bytes[progress.offset + length - 1];

				return {
					offset: progress.offset + length,
					stepState: emit({
						stepState: progress.stepState,
						text: char,
						start: first.start,
						end: last.end,
					}),
				};
			},
			{ offset: 0, stepState },
		);

		bytes.length = 0;

		return decoded.stepState;
	} catch {
		return null;
	}
}
