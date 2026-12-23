import type { DecodeProgress } from "./literal";

export function emit({
	stepState,
	text,
	start,
	end,
}: {
	readonly stepState: DecodeProgress;
	readonly text: string;
	readonly start: number;
	readonly end: number;
}): DecodeProgress {
	for (const char of text) {
		const span = { start, end };
		stepState.buffers.spans.push(span);

		if (char.length === 2) {
			stepState.buffers.spans.push({ start, end });
		}
	}

	return { ...stepState, text: stepState.text + text, contentEnd: end };
}
