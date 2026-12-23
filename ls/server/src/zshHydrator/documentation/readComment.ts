import { addValue } from "../../util/addValue";
import { appendItems } from "../../util/appendItems";
import { collectArray } from "../../util/collectArray";
import type { CommentNode } from "../../zshParser/ast";
import { commentPayload, type HydrationOptions } from "../directive";
import { parseDirective } from "../parseDirective";
import { finishSection } from "./finishSection";
import type { DocumentationProgress, SectionKind } from "./index";
import { parseParameter } from "./parameter";

type SectionHeader = {
	readonly kind: SectionKind;
	readonly length: number;
};

function sectionHeader(payload: string): SectionHeader | null {
	if (payload.startsWith("REPLY:")) {
		return { kind: "reply", length: 6 };
	}

	if (payload.startsWith("return:")) {
		return { kind: "returns", length: 7 };
	}

	return payload.startsWith("example:") ? { kind: "example", length: 8 } : null;
}

export function readComment({
	docState,
	comment,
	source,
	options,
}: {
	readonly docState: DocumentationProgress;
	readonly comment: CommentNode;
	readonly source: string;
	readonly options: HydrationOptions;
}): DocumentationProgress {
	const info = commentPayload(comment);
	const payload = info.text;
	const header = sectionHeader(payload);

	if (
		header &&
		!(
			docState.section?.kind === "example" &&
			info.start > docState.section.indent
		)
	) {
		const finished = finishSection(docState, source);

		return {
			...finished,
			section: {
				kind: header.kind,
				indent: info.start,
				first: comment,
				last: comment,
				text: collectArray([payload.slice(header.length).trimStart()]),
			},
			exampleComments:
				header.kind === "example"
					? addValue(finished.exampleComments, comment.range.start.offset)
					: finished.exampleComments,
		};
	}

	const section = docState.section;

	if (section?.kind === "example") {
		const content = comment.text.slice(
			comment.text.startsWith("# ") ? 2 : comment.text.startsWith("#") ? 1 : 0,
		);

		return {
			...docState,
			section: {
				...section,
				last: comment,
				text: appendItems(section.text, content),
			},
			exampleComments: addValue(
				docState.exampleComments,
				comment.range.start.offset,
			),
		};
	}

	if (parseDirective(comment, options)) {
		return docState;
	}

	if (payload.startsWith("$")) {
		const finished = finishSection(docState, source);
		const parameter = parseParameter(comment);

		return parameter
			? {
					...finished,
					sections: {
						...finished.sections,
						parameters: appendItems(finished.sections.parameters, parameter),
					},
				}
			: {
					...finished,
					diagnostics: appendItems(finished.diagnostics, {
						kind: "invalidParameterDoc",
						range: comment.range,
						message:
							"Expected $parameter[?]: description, optionally with [code] before the colon",
					}),
				};
	}

	if (section) {
		return {
			...docState,
			section: {
				...section,
				last: comment,
				text: appendItems(section.text, payload),
			},
		};
	}

	return {
		...docState,
		sections: {
			...docState.sections,
			description: appendItems(docState.sections.description, {
				kind: "docDescription",
				range: comment.range,
				raw: comment.text,
				text: payload,
			}),
		},
	};
}
