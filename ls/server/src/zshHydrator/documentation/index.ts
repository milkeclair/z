import { pushStack, type Stack, stackValues } from '../../util/stack';
import type { CommentNode, DocBlockNode } from '../../zshParser/ast';
import { commentPayload } from '../comment';
import { findDirectiveNamespace, type HydrationOptions } from '../directive';
import { parseParameter } from './parameter';
import type {
  DocDescription,
  DocExample,
  DocReply,
  DocReturn,
  FunctionDocumentation,
  HydrationDiagnostic,
  ParameterDoc,
} from './types';

export type { FunctionDocumentation, FunctionParameter, HydrationDiagnostic } from './types';

type SectionKind = 'reply' | 'returns' | 'example';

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

type DocumentationProgress = {
  readonly records: DocumentationRecords;
  readonly sections: DocumentationSections;
  readonly exampleComments: Stack<number> | null;
  readonly section: Section | null;
};

type SectionHeader = {
  readonly kind: SectionKind;
  readonly prefix: string;
};

const sectionHeaders: readonly SectionHeader[] = [
  { kind: 'reply', prefix: 'REPLY:' },
  { kind: 'returns', prefix: 'return:' },
  { kind: 'example', prefix: 'example:' },
];

function sectionHeader(payload: string): SectionHeader | null {
  return sectionHeaders.find(({ prefix }) => payload.startsWith(prefix)) ?? null;
}

function finishSection(state: DocumentationProgress, source: string): DocumentationProgress {
  const section = state.section;

  if (!section) {
    return state;
  }

  const range = { start: section.first.range.start, end: section.last.range.end };
  const raw = source.slice(range.start.offset, range.end.offset);

  const lines = Array.from(stackValues(section.text)).toReversed();
  const first = lines.findIndex((line) => line.trim() !== '');
  const last = lines.findLastIndex((line) => line.trim() !== '');
  const joined = first < 0 ? '' : lines.slice(first, last + 1).join('\n');
  const text = section.kind === 'example' ? joined : joined.trim();

  const base = { ...state, section: null };

  switch (section.kind) {
    case 'reply':
      return {
        ...base,
        sections: { ...state.sections, reply: { kind: 'docReply', range, raw, text } },
      };
    case 'returns':
      return {
        ...base,
        sections: { ...state.sections, returns: { kind: 'docReturn', range, raw, text } },
      };
    case 'example':
      return {
        ...base,
        sections: {
          ...state.sections,
          examples: pushStack({ kind: 'docExample', range, raw, text }, state.sections.examples),
        },
      };
  }
}

type DocumentationContext = {
  readonly source: string;
  readonly options: HydrationOptions;
};

function readComment(
  state: DocumentationProgress,
  comment: CommentNode,
  context: DocumentationContext,
): DocumentationProgress {
  const { source, options } = context;
  const info = commentPayload(comment);
  const payload = info.text;
  const header = sectionHeader(payload);

  if (header && !(state.section?.kind === 'example' && info.start > state.section.indent)) {
    const finished = finishSection(state, source);

    return {
      ...finished,
      section: {
        kind: header.kind,
        indent: info.start,
        first: comment,
        last: comment,
        text: pushStack(payload.slice(header.prefix.length).trimStart()),
      },
      exampleComments:
        header.kind === 'example'
          ? pushStack(comment.range.start.offset, finished.exampleComments)
          : finished.exampleComments,
    };
  }

  const section = state.section;

  if (section?.kind === 'example') {
    const content = comment.text.slice(
      comment.text.startsWith('# ') ? 2 : comment.text.startsWith('#') ? 1 : 0,
    );

    return {
      ...state,
      section: { ...section, last: comment, text: pushStack(content, section.text) },
      exampleComments: pushStack(comment.range.start.offset, state.exampleComments),
    };
  }

  if (findDirectiveNamespace(payload, options)) {
    return state;
  }

  if (payload.startsWith('$')) {
    const finished = finishSection(state, source);
    const parameter = parseParameter(comment);

    return parameter
      ? {
          ...finished,
          records: {
            ...finished.records,
            parameters: pushStack(parameter, finished.records.parameters),
          },
        }
      : {
          ...finished,
          records: {
            ...finished.records,
            diagnostics: pushStack(
              {
                kind: 'invalidParameterDoc',
                range: comment.range,
                message:
                  'Expected $parameter[?]: description, optionally with [code] before the colon',
              },
              finished.records.diagnostics,
            ),
          },
        };
  }

  if (section) {
    return {
      ...state,
      section: { ...section, last: comment, text: pushStack(payload, section.text) },
    };
  }

  return {
    ...state,
    records: {
      ...state.records,
      description: pushStack(
        {
          kind: 'docDescription',
          range: comment.range,
          raw: comment.text,
          text: payload,
        },
        state.records.description,
      ),
    },
  };
}

export function parseFunctionDocumentation(
  block: DocBlockNode,
  source: string,
  options: HydrationOptions = {},
): {
  readonly documentation: FunctionDocumentation;
  readonly exampleComments: ReadonlySet<number>;
} {
  const initial: DocumentationProgress = {
    records: { description: null, parameters: null, diagnostics: null },
    sections: { examples: null, reply: null, returns: null },
    exampleComments: null,
    section: null,
  };
  const context: DocumentationContext = { source, options };
  const parsed = block.comments.reduce(
    (state, comment) => readComment(state, comment, context),
    initial,
  );
  const result = finishSection(parsed, source);

  return {
    documentation: {
      kind: 'functionDocumentation',
      range: block.range,
      raw: source.slice(block.range.start.offset, block.range.end.offset),
      description: Array.from(stackValues(result.records.description)).toReversed(),
      parameters: Array.from(stackValues(result.records.parameters)).toReversed(),
      reply: result.sections.reply,
      returns: result.sections.returns,
      examples: Array.from(stackValues(result.sections.examples)).toReversed(),
      diagnostics: Array.from(stackValues(result.records.diagnostics)).toReversed(),
    },
    exampleComments: new Set(Array.from(stackValues(result.exampleComments)).toReversed()),
  };
}
