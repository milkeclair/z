import type { SourceRange } from '../../zshParser/source/location';

type DocNode<Kind extends string> = {
  readonly kind: Kind;
  readonly range: SourceRange;
  readonly raw: string;
};

export type ClassReferenceType = {
  readonly className: string;
  readonly access: 'read' | 'write' | 'owner';
};

type ParameterDetails = {
  readonly optional: boolean;
  readonly description: string;
  readonly annotation:
    | { readonly code: readonly string[]; readonly classReference?: never }
    | { readonly code: null; readonly classReference?: ClassReferenceType };
};

export type FunctionParameter = ParameterDetails &
  (
    | { readonly kind: 'named'; readonly name: string }
    | { readonly kind: 'positional'; readonly position: number }
    | { readonly kind: 'rest'; readonly name: '@' | '*' }
  );

export type ParameterDoc = {
  readonly syntax: {
    readonly range: SourceRange;
    readonly raw: string;
    readonly markerRange: SourceRange;
  };
  readonly parameter: FunctionParameter;
};

export type DocDescription = DocNode<'docDescription'> & {
  readonly text: string;
};

export type DocReply = DocNode<'docReply'> & {
  readonly text: string;
};

export type DocReturn = DocNode<'docReturn'> & {
  readonly text: string;
};

export type DocExample = DocNode<'docExample'> & {
  readonly text: string;
};

export type HydrationDiagnostic = {
  readonly kind: 'invalidParameterDoc';
  readonly range: SourceRange;
  readonly message: string;
};

type DocumentationSections = {
  readonly description: readonly DocDescription[];
  readonly reply: DocReply | null;
  readonly returns: DocReturn | null;
  readonly examples: readonly DocExample[];
};

/** 原文範囲とコメントは所有するDocBlockNodeを参照する。 */
export type FunctionDocumentation = {
  readonly kind: 'functionDocumentation';
  readonly sections: DocumentationSections;
  readonly parameters: readonly ParameterDoc[];
  readonly diagnostics: readonly HydrationDiagnostic[];
};
