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
		return beginSection({ docState, source, comment, header, info });
	}

	if (docState.section?.kind === "example") {
		return appendExample(docState, comment);
	}

	const section = docState.section;

	if (parseDirective(comment, options)) {
		return docState;
	}

	if (payload.startsWith("$")) {
		return appendParameter({ comment, docState, source });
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

type SectionInput = {
	readonly docState: DocumentationProgress;
	readonly source: string;
	readonly comment: CommentNode;
	readonly header: NonNullable<ReturnType<typeof sectionHeader>>;
	readonly info: ReturnType<typeof commentPayload>;
};

function beginSection({
	docState,
	source,
	comment,
	header,
	info,
}: SectionInput): DocumentationProgress {
	const payload = info.text;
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

function appendExample(
	docState: DocumentationProgress,
	comment: CommentNode,
): DocumentationProgress {
	const section = docState.section;

	if (!section) {
		return docState;
	}

	const content = comment.text.replace(/^# ?/, "");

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

function appendParameter({
	comment,
	docState,
	source,
}: Pick<
	SectionInput,
	"comment" | "docState" | "source"
>): DocumentationProgress {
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
