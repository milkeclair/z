import { codeRanges } from "../../embeddedCode/codeRanges";
import { textPosition } from "../../embeddedCode/textPosition";
import type { Span } from "../../serverCapability/semanticTokens";
import { DEPTH_PRIORITY } from "./depthPriority";
import type { AddInput, Progress } from "./spans";

export function add({
	progress,
	range,
	style: { type, priority },
	program,
	maxSpans,
}: AddInput): Progress {
	if (progress.remaining <= 0 || progress.spans.length >= maxSpans) {
		return progress;
	}

	const length = Math.min(
		range.end.offset - range.start.offset,
		progress.remaining,
	);
	const bounded =
		length < range.end.offset - range.start.offset
			? {
					...range,
					end: textPosition(
						program.sourceText.lineStarts,
						range.start.offset + length,
					),
				}
			: range;
	const physical = codeRanges({
		source: program.mapping.source,
		range: bounded,
		maxRanges: maxSpans - progress.spans.length,
	})
		.filter((range) => range.end.offset > range.start.offset)
		.map(
			(range): Span => ({
				start: range.start.offset,
				end: range.end.offset,
				type,
				priority: program.nesting.depth * DEPTH_PRIORITY + priority,
			}),
		);

	return {
		...progress,
		remaining: progress.remaining - length,
		spans: progress.spans.concat(physical),
	};
}
