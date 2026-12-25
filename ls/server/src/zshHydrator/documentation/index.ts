import { pushStack, type Stack, stackValues } from '../../util/stack';
import type { CommentNode, DocBlockNode } from '../../zshParser/ast';
import type { HydrationOptions } from '../directive';
import { commentEvent, type SectionKind } from './commentEvent';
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

function finishSection(progress: DocumentationProgress, source: string): DocumentationProgress {
  const section = progress.section;

  if (!section) {
    return progress;
  }

  const range = { start: section.first.range.start, end: section.last.range.end };
  const raw = source.slice(range.start.offset, range.end.offset);

  const lines = Array.from(stackValues(section.text)).toReversed();
  const first = lines.findIndex((line) => line.trim() !== '');
  const last = lines.findLastIndex((line) => line.trim() !== '');
  const joined = first < 0 ? '' : lines.slice(first, last + 1).join('\n');
  const text = section.kind === 'example' ? joined : joined.trim();

  const base = { ...progress, section: null };

  switch (section.kind) {
    case 'reply':
      return {
        ...base,
        sections: { ...progress.sections, reply: { kind: 'docReply', range, raw, text } },
      };
    case 'returns':
      return {
        ...base,
        sections: { ...progress.sections, returns: { kind: 'docReturn', range, raw, text } },
      };
    case 'example':
      return {
        ...base,
        sections: {
          ...progress.sections,
          examples: pushStack({ kind: 'docExample', range, raw, text }, progress.sections.examples),
        },
      };
  }
}

type DocumentationContext = {
  readonly source: string;
  readonly options: HydrationOptions;
};

function recordParameter(
  progress: DocumentationProgress,
  comment: CommentNode,
): DocumentationProgress {
  const parameter = parseParameter(comment);

  if (parameter) {
    return {
      ...progress,
      records: {
        ...progress.records,
        parameters: pushStack(parameter, progress.records.parameters),
      },
    };
  }

  return {
    ...progress,
    records: {
      ...progress.records,
      diagnostics: pushStack(
        {
          kind: 'invalidParameterDoc',
          range: comment.range,
          message: 'Expected $parameter[?]: description, optionally with [code] before the colon',
        },
        progress.records.diagnostics,
      ),
    },
  };
}

function readComment({
  progress,
  comment,
  context,
}: {
  readonly progress: DocumentationProgress;
  readonly comment: CommentNode;
  readonly context: DocumentationContext;
}): DocumentationProgress {
  const { source, options } = context;
  const section = progress.section;
  const event = commentEvent({ comment, section, options });

  switch (event.kind) {
    case 'section': {
      const finished = finishSection(progress, source);

      return {
        ...finished,
        section: {
          kind: event.sectionKind,
          indent: event.indent,
          first: comment,
          last: comment,
          text: pushStack(event.text),
        },
        exampleComments:
          event.sectionKind === 'example'
            ? pushStack(comment.range.start.offset, finished.exampleComments)
            : finished.exampleComments,
      };
    }
    case 'directive':
      return progress;
    case 'parameter':
      return recordParameter(finishSection(progress, source), comment);
    case 'text':
      if (section) {
        return {
          ...progress,
          section: { ...section, last: comment, text: pushStack(event.text, section.text) },
          exampleComments:
            section.kind === 'example'
              ? pushStack(comment.range.start.offset, progress.exampleComments)
              : progress.exampleComments,
        };
      }

      return {
        ...progress,
        records: {
          ...progress.records,
          description: pushStack(
            {
              kind: 'docDescription',
              range: comment.range,
              raw: comment.text,
              text: event.text,
            },
            progress.records.description,
          ),
        },
      };
  }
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
    records: { description: null, parameters: null, diagnostics: null },
    sections: { examples: null, reply: null, returns: null },
    exampleComments: null,
    section: null,
  };
  const context: DocumentationContext = { source, options };
  const parsed = block.comments.reduce(
    (progress, comment) => readComment({ progress, comment, context }),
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
