import { appendItems } from "../../util/appendItems";
import { skipWhile } from "../../util/skipWhile";
import type { DocumentationProgress } from "./index";

export function finishSection(
	docState: DocumentationProgress,
	source: string,
): DocumentationProgress {
	const section = docState.section;

	if (!section) {
		return docState;
	}

	const range = {
		start: section.first.range.start,
		end: section.last.range.end,
	};
	const raw = source.slice(range.start.offset, range.end.offset);
	const lines = skipWhile(
		skipWhile(section.text, (line) => line.trim() === "").toReversed(),
		(line) => line.trim() === "",
	).toReversed();
	const joined = lines.join("\n");
	const text = section.kind === "example" ? joined : joined.trim();

	const base = { ...docState, section: null };

	switch (section.kind) {
		case "reply":
			return {
				...base,
				sections: {
					...base.sections,
					reply: { kind: "docReply", range, raw, text },
				},
			};
		case "returns":
			return {
				...base,
				sections: {
					...base.sections,
					returns: { kind: "docReturn", range, raw, text },
				},
			};
		case "example":
			return {
				...base,
				sections: {
					...base.sections,
					examples: appendItems(docState.sections.examples, {
						kind: "docExample",
						range,
						raw,
						text,
					}),
				},
			};
	}
}
