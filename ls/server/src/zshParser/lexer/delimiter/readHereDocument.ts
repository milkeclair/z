import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { hereDocHeader } from "./hereDocHeader";
import { hereDocEnd } from "./heredoc";
import type {
	DelimiterMode,
	DelimiterStep,
	delimitedEnd,
	Frame,
	HereDoc,
	Progress,
} from "./index";
import { replace } from "./replace";

function pendingHeredocEnd({
	text,
	start,
	requests,
}: {
	readonly text: string;
	readonly start: number;
	readonly requests: readonly HereDoc[];
}): number | null {
	return loop<
		{
			readonly index: number;
			readonly offset: number;
		},
		number | null
	>({ index: 0, offset: start }, (scanState) => {
		const request = requests[scanState.index];

		if (!request) {
			return done(scanState.offset);
		}

		const ending = hereDocEnd({ text, start: scanState.offset, request });

		return ending
			? again({ index: scanState.index + 1, offset: ending.end })
			: done(null);
	});
}

type HeredocInput = {
	readonly text: string;
	readonly progress: Progress;
	readonly frame: Frame;
	readonly mode: DelimiterMode;
	readonly scan: typeof delimitedEnd;
};

export function readHereDocument({
	scan,
	text,
	progress,
	frame,
	mode,
}: HeredocInput): DelimiterStep | null {
	const { index } = progress;
	const char = text[index];

	if (
		mode === "shell" &&
		(frame.kind === "paren" || frame.kind === "backtick") &&
		text.startsWith("<<", index) &&
		!text.startsWith("<<<", index)
	) {
		const header = hereDocHeader({ text, start: index, scan });

		if (header) {
			const request = {
				delimiter: header.delimiter,
				quoted: header.quoted,
				stripTabs: header.stripTabs,
			};

			return again(
				replace({
					progress,
					frame: { ...frame, hereDocs: [...(frame.hereDocs ?? []), request] },
					index: header.end,
				}),
			);
		}
	}

	if (char === "\n" && frame.hereDocs?.length) {
		const ending = pendingHeredocEnd({
			text,
			start: index + 1,
			requests: frame.hereDocs,
		});

		return ending === null
			? done(null)
			: again(
					replace({
						progress,
						frame: { ...frame, hereDocs: [], commandStart: true },
						index: ending,
					}),
				);
	}

	return null;
}
