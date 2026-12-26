import type { CodeProgram } from '../../embeddedCode/program';
import type { FileNode } from '../../zshParser/ast';
import { foldAst } from '../../zshParser/astTraversal/fold';
import type { Token } from '../../zshParser/lexer';
import type { SourceRange } from '../../zshParser/source/location';
import { type SpanCollector, spanCollector } from './collector';
import { classifySyntax } from './syntaxClassification';
import { classifyToken } from './tokenClassification';
import type { Span } from './types';

/** 所有する各構文を分類し、字句上の構文要素を調べるための単語範囲も取得する。 */
function syntaxSpans(ast: FileNode, collector: SpanCollector): readonly SourceRange[] {
  const words: SourceRange[] = [];

  return foldAst(ast, {
    initial: words,
    reduce: (ranges, { node }) => {
      if (collector.isFull()) {
        return { accumulator: ranges, control: 'stop' };
      }

      if (node.kind === 'word') {
        ranges.push(node.range);
      }

      for (const classified of classifySyntax(node)) {
        collector.append(classified);
      }

      return { accumulator: ranges };
    },
  });
}

/** 単語とトークンの範囲をそれぞれ順に進め、ASTが分類済みの単語を再分類しない。 */
function tokenSpans({
  tokens,
  words,
  collector,
}: {
  readonly tokens: readonly Token[];
  readonly words: readonly SourceRange[];
  readonly collector: SpanCollector;
}): void {
  const sortedWords = words.toSorted((left, right) => left.start.offset - right.start.offset);
  const covered = { index: 0, end: -1 };

  for (const token of tokens) {
    if (collector.isFull()) {
      break;
    }

    while (
      covered.index < sortedWords.length &&
      sortedWords[covered.index].start.offset <= token.range.start.offset
    ) {
      covered.end = Math.max(covered.end, sortedWords[covered.index].end.offset);
      covered.index += 1;
    }

    const classified = classifyToken(token, covered.end);

    if (classified) {
      collector.append(classified);
    }
  }
}

/** 内側のASTに従って分類し、物理的に連続する元文書の範囲へ戻す。 */
export function programSpans(
  program: Pick<CodeProgram, 'embedding' | 'document' | 'depth'>,
  maxSpans: number,
): readonly Span[] {
  const { ast, tokens } = program.document.parsed.analysis;
  const collector = spanCollector({
    projection: {
      root: program.embedding.positions.root,
      lineStarts: program.embedding.decoded.lineStarts,
      depth: program.depth,
    },
    textLength: program.embedding.decoded.literal.text.length,
    maxSpans,
  });
  const words = syntaxSpans(ast, collector);

  if (!collector.isFull()) {
    tokenSpans({ tokens, words, collector });
  }

  return collector.result();
}
