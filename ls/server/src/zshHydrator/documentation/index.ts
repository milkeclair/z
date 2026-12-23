import { collectArray } from "../../util/collectArray";
import { makeSet } from "../../util/makeSet";
import type { CommentNode, DocBlockNode } from "../../zshParser/ast";
import type { HydrationOptions } from "../directive";
import { finishSection } from "./finishSection";
import { readComment } from "./readComment";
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

export type SectionKind = "reply" | "returns" | "example";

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

export type DocumentationProgress = {
	readonly sections: ParsedSections;
	readonly diagnostics: ReadonlyArray<HydrationDiagnostic>;
	readonly exampleComments: ReadonlySet<number>;
	readonly section: Section | null;
};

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
