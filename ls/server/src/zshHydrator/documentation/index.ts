import { pushStack, stackValues } from '../../util/stack';
import type { CommentNode, DocBlockNode } from '../../zshParser/ast';
import type { HydrationOptions } from '../directive';
import { commentEvent } from './commentEvent';
import { finishSection } from './finishSection';
import { parseParameter } from './parameter';
import type { DocumentationProgress } from './progress';
import type { FunctionDocumentation } from './types';

export type { FunctionDocumentation, FunctionParameter, HydrationDiagnostic } from './types';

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
      sections: {
        description: Array.from(stackValues(result.records.description)).toReversed(),
        reply: result.sections.reply,
        returns: result.sections.returns,
        examples: Array.from(stackValues(result.sections.examples)).toReversed(),
      },
      parameters: Array.from(stackValues(result.records.parameters)).toReversed(),
      diagnostics: Array.from(stackValues(result.records.diagnostics)).toReversed(),
    },
    exampleComments: new Set(Array.from(stackValues(result.exampleComments)).toReversed()),
  };
}
