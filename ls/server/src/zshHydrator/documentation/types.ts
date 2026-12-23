import type { SourceRange } from "../../zshParser/lexer";

type DocNode<Kind extends string> = {
	readonly kind: Kind;
	readonly range: SourceRange;
	readonly raw: string;
};

type ParameterAnnotation = {
	readonly optional: boolean;
	readonly valueType?: "code";
	readonly literalValues?: readonly string[];
	readonly description: string;
	readonly markerRange: SourceRange;
};

type ParameterBase<Kind extends string> = DocNode<Kind> & {
	readonly annotation: ParameterAnnotation;
};

export type PositionalParameterDoc = ParameterBase<"positionalParameterDoc"> & {
	readonly position: number;
};

export type NamedParameterDoc = ParameterBase<"namedParameterDoc"> & {
	readonly name: string;
};

export type RestParameterDoc = ParameterBase<"restParameterDoc"> & {
	readonly parameter: "@" | "*";
};

export type ParameterDoc =
	PositionalParameterDoc | NamedParameterDoc | RestParameterDoc;

export type DocDescription = DocNode<"docDescription"> & {
	readonly text: string;
};

export type DocReply = DocNode<"docReply"> & {
	readonly text: string;
};

export type DocReturn = DocNode<"docReturn"> & {
	readonly text: string;
};

export type DocExample = DocNode<"docExample"> & {
	readonly text: string;
};

export type DocumentationNode =
	ParameterDoc | DocDescription | DocReply | DocReturn | DocExample;

export type HydrationDiagnostic = {
	readonly kind: "invalidParameterDoc";
	readonly range: SourceRange;
	readonly message: string;
};

type DocumentationSections = {
	readonly description: readonly DocDescription[];
	readonly parameters: readonly ParameterDoc[];
	readonly reply: DocReply | null;
	readonly returns: DocReturn | null;
	readonly examples: readonly DocExample[];
};

export type FunctionDocumentation = DocNode<"functionDocumentation"> & {
	readonly sections: DocumentationSections;
	readonly diagnostics: readonly HydrationDiagnostic[];
};
