import type { Stack } from '../../util/stack';
import type { CommentNode } from '../../zshParser/ast';
import type { SectionKind } from './commentEvent';
import type {
  DocDescription,
  DocExample,
  DocReply,
  DocReturn,
  HydrationDiagnostic,
  ParameterDoc,
} from './types';

type Section = {
  readonly kind: SectionKind;
  readonly indent: number;
  readonly first: CommentNode;
  readonly last: CommentNode;
  readonly text: Stack<string>;
};

type DocumentationRecords = {
  readonly description: Stack<DocDescription> | null;
  readonly parameters: Stack<ParameterDoc> | null;
  readonly diagnostics: Stack<HydrationDiagnostic> | null;
};

type DocumentationSections = {
  readonly examples: Stack<DocExample> | null;
  readonly reply: DocReply | null;
  readonly returns: DocReturn | null;
};

export type DocumentationProgress = {
  readonly records: DocumentationRecords;
  readonly sections: DocumentationSections;
  readonly exampleComments: Stack<number> | null;
  readonly section: Section | null;
};
