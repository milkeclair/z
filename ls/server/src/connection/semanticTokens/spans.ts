import type { CodeProgram } from '../../embeddedCode/program';
import { type CodeSourceMap, codeRanges } from '../../embeddedSource/sourceMap';
import { textPosition } from '../../embeddedSource/textCoordinates';
import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack, stackValues } from '../../util/stack';
import type { FileNode } from '../../zshParser/ast';
import { foldAst } from '../../zshParser/astTraversal/fold';
import type { Token } from '../../zshParser/lexer';
import type { SourceRange } from '../../zshParser/source/location';
import { classifySyntax } from './syntaxClassification';
import { classifyToken } from './tokenClassification';
import type { Classified, Span } from './types';

type Budget = {
  readonly remainingText: number;
  readonly remainingSpans: number;
};

type Progress = {
  readonly chunks: Stack<readonly Span[]> | null;
  readonly words: Stack<SourceRange> | null;
  readonly budget: Budget;
};

type Projection = {
  readonly root: CodeSourceMap;
  readonly lineStarts: readonly number[];
  readonly depth: number;
};

const EMBEDDING_PRIORITY_STRIDE = 100;
const TEXT_BUDGET_FACTOR = 8;

function projectSpan({
  progress,
  classified,
  projection,
}: {
  readonly progress: Progress;
  readonly classified: Classified;
  readonly projection: Projection;
}): Progress {
  const { remainingText, remainingSpans } = progress.budget;

  if (remainingText <= 0 || remainingSpans <= 0) {
    return progress;
  }

  const { range, type, priority } = classified;
  const length = Math.min(range.end.offset - range.start.offset, remainingText);
  const bounded =
    length < range.end.offset - range.start.offset
      ? {
          ...range,
          end: textPosition(projection.lineStarts, range.start.offset + length),
        }
      : range;
  const spans = codeRanges({ source: projection.root, range: bounded, maxRanges: remainingSpans })
    .filter((range) => range.end.offset > range.start.offset)
    .map(
      (range): Span => ({
        start: range.start.offset,
        end: range.end.offset,
        type,
        priority: projection.depth * EMBEDDING_PRIORITY_STRIDE + priority,
      }),
    );

  return {
    ...progress,
    chunks: spans.length ? pushStack(spans, progress.chunks) : progress.chunks,
    budget: {
      remainingText: remainingText - length,
      remainingSpans: remainingSpans - spans.length,
    },
  };
}

function syntaxSpans({
  ast,
  budget,
  projection,
}: {
  readonly ast: FileNode;
  readonly budget: Budget;
  readonly projection: Projection;
}): Progress {
  const initial: Progress = {
    chunks: null,
    words: null,
    budget,
  };

  return foldAst(ast, {
    initial,
    reduce: (rendering, { node }) => {
      const words = node.kind === 'word' ? pushStack(node.range, rendering.words) : rendering.words;
      const classified = classifySyntax(node);

      return {
        accumulator: classified.reduce(
          (previous, span) => projectSpan({ progress: previous, classified: span, projection }),
          words === rendering.words ? rendering : { ...rendering, words },
        ),
      };
    },
  });
}

function tokenSpans({
  tokens,
  syntax,
  projection,
}: {
  readonly tokens: readonly Token[];
  readonly syntax: Progress;
  readonly projection: Projection;
}): Progress {
  const sortedWords = Array.from(stackValues(syntax.words))
    .toReversed()
    .toSorted((left, right) => left.start.offset - right.start.offset);
  const result = tokens.reduce(
    (previous, token) => {
      const covered = loop({ index: previous.wordIndex, end: previous.coveredEnd }, (current) =>
        current.index < sortedWords.length &&
        sortedWords[current.index].start.offset <= token.range.start.offset
          ? again({
              index: current.index + 1,
              end: Math.max(current.end, sortedWords[current.index].end.offset),
            })
          : done(current),
      );
      const classified = classifyToken(token, covered.end);

      return {
        wordIndex: covered.index,
        coveredEnd: covered.end,
        rendering: classified
          ? projectSpan({ progress: previous.rendering, classified, projection })
          : previous.rendering,
      };
    },
    { wordIndex: 0, coveredEnd: -1, rendering: syntax },
  );

  return result.rendering;
}

/** 内側のASTに従って分類し、物理的に連続する元文書の範囲へ戻す。 */
export function programSpans(program: CodeProgram, maxSpans: number): readonly Span[] {
  const projection: Projection = {
    root: program.embedding.positions.root,
    lineStarts: program.embedding.decoded.lineStarts,
    depth: program.depth,
  };
  const { ast, tokens } = program.document.parsed.analysis;
  const budget = {
    remainingText: program.embedding.decoded.literal.text.length * TEXT_BUDGET_FACTOR,
    remainingSpans: maxSpans,
  };
  const syntax = syntaxSpans({ ast, budget, projection });

  const rendering =
    syntax.budget.remainingText <= 0 || syntax.budget.remainingSpans <= 0
      ? syntax
      : tokenSpans({ tokens, syntax, projection });

  return Array.from(stackValues(rendering.chunks)).toReversed().flat();
}
