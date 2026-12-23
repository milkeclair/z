import { addValue } from "../../util/addValue";
import { appendItems } from "../../util/appendItems";
import { collectArray } from "../../util/collectArray";
import { makeSet } from "../../util/makeSet";
import { skipWhile } from "../../util/skipWhile";
import type { CommentNode, DocBlockNode } from "../../zshParser/ast";
import { commentPayload, type HydrationOptions } from "../directive";
import { parseDirective } from "../parseDirective";
import { parseParameter } from "./parameter";
import type {
	DocDescription,
	DocExample,
	DocReply,
	DocReturn,
	FunctionDocumentation,
	HydrationDiagnostic,
	ParameterDoc,
} from "./types";

export type * from "./types";

type SectionKind = "reply" | "returns" | "example";

type Section = {
	readonly kind: SectionKind;
	readonly indent: number;
	readonly first: CommentNode;
	readonly last: CommentNode;
	readonly text: ReadonlyArray<string>;
};

type ParsedSections = {
	readonly description: ReadonlyArray<DocDescription>;
	readonly parameters: ReadonlyArray<ParameterDoc>;
	readonly examples: ReadonlyArray<DocExample>;
	readonly reply: DocReply | null;
	readonly returns: DocReturn | null;
};

type DocumentationProgress = {
	readonly sections: ParsedSections;
	readonly diagnostics: ReadonlyArray<HydrationDiagnostic>;
	readonly exampleComments: ReadonlySet<number>;
	readonly section: Section | null;
};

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

function finishSection(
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

function readComment({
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

export function parseFunctionDocumentation({
	block,
	source,
	options = {},
}: {
	readonly block: DocBlockNode;
	readonly source: string;
	readonly options?: HydrationOptions;
}): {
	readonly documentation: FunctionDocumentation;
	readonly exampleComments: ReadonlySet<number>;
} {
	const initial: DocumentationProgress = {
		sections: {
			description: collectArray(),
			parameters: collectArray(),
			examples: collectArray(),
			reply: null,
			returns: null,
		},
		diagnostics: collectArray(),
		exampleComments: makeSet(),
		section: null,
	};
	const parsed = block.comments.reduce(
		(docState, comment) => readComment({ docState, comment, source, options }),
		initial,
	);
	const result = finishSection(parsed, source);

	return {
		documentation: {
			kind: "functionDocumentation",
			range: block.range,
			raw: source.slice(block.range.start.offset, block.range.end.offset),
			sections: {
				description: result.sections.description,
				parameters: result.sections.parameters,
				reply: result.sections.reply,
				returns: result.sections.returns,
				examples: result.sections.examples,
			},
			diagnostics: result.diagnostics,
		},
		exampleComments: new Set(result.exampleComments),
	};
}
