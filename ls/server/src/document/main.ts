import { appendItems, collectArray } from "../util/collections";
import { sectionExtractRegexes, sectionRegexes } from "./regex";
import type { Result, Section } from "./type";

type DocumentationState = {
	readonly section: Section;
	readonly description: ReadonlyArray<string>;
	readonly example: ReadonlyArray<string>;
	readonly result: Result;
};

function readLine(
	progress: DocumentationState,
	line: string,
): DocumentationState {
	const text = line.trim();

	if (text === "") {
		return progress;
	}

	if (sectionRegexes.parameters.test(text)) {
		const match = text.match(sectionExtractRegexes.parameters) || ["", ""];

		return {
			...progress,
			section: "parameters",
			result: {
				...progress.result,
				parameters: [
					...progress.result.parameters,
					{ name: match[1], description: match[2] },
				],
			},
		};
	}

	if (sectionRegexes.reply.test(text)) {
		const match = text.match(sectionExtractRegexes.reply) || [""];

		return {
			...progress,
			section: "reply",
			result: { ...progress.result, reply: match[1] },
		};
	}

	if (sectionRegexes.return.test(text)) {
		const match = text.match(sectionExtractRegexes.return) || [""];

		return {
			...progress,
			section: "return",
			result: { ...progress.result, return: match[1] },
		};
	}

	if (sectionRegexes.example.test(text)) {
		return { ...progress, section: "example" };
	}

	if (progress.section === "example") {
		const match = text.match(sectionExtractRegexes.example) || [""];

		return { ...progress, example: appendItems(progress.example, match[1]) };
	}

	if (progress.section === "description") {
		const match = text.match(sectionExtractRegexes.description) || [""];

		return {
			...progress,
			description: appendItems(progress.description, match[1]),
		};
	}

	return progress;
}

export function Document(commentText: string): Result {
	const initial: DocumentationState = {
		section: "description",
		description: collectArray(),
		example: collectArray(),
		result: {
			description: "",
			parameters: [],
			reply: "",
			return: "",
			example: "",
		},
	};
	const parsed = commentText.split("\n").reduce(readLine, initial);

	return {
		...parsed.result,
		description: parsed.description.join("\n"),
		example: parsed.example.join("\n"),
	};
}
