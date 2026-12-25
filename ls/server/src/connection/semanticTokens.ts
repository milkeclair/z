import type { TextDocument } from 'vscode-languageserver-textdocument';
import type { CodeProgram } from '../embeddedCode/program';
import { again, done, loop } from '../util/loop';
import { pushStack, type Stack, stackValues } from '../util/stack';
import { disjoint } from './semanticTokens/disjoint';
import { encodeSpans } from './semanticTokens/encode';
import { programSpans } from './semanticTokens/spans';
import { MAX_HIGHLIGHT_SPANS, type Span } from './semanticTokens/types';

/** 解析済みのコード引数だけを色分けし、標準semantic token形式へ変換する。 */
export function zSemanticTokens({
  document,
  programs,
}: {
  readonly document: TextDocument;
  readonly programs: readonly CodeProgram[];
}): {
  readonly data: readonly number[];
} {
  type Rendering = {
    readonly index: number;
    readonly remaining: number;
    readonly chunks: Stack<readonly Span[]> | null;
  };
  const initial: Rendering = { index: 0, remaining: MAX_HIGHLIGHT_SPANS, chunks: null };
  const chunks = loop<Rendering, Stack<readonly Span[]> | null>(initial, (rendering) => {
    const program = programs[rendering.index];

    if (!program || rendering.remaining <= 0) {
      return done(rendering.chunks);
    }

    const spans = programSpans(program, rendering.remaining);

    return again({
      index: rendering.index + 1,
      remaining: rendering.remaining - spans.length,
      chunks: spans.length ? pushStack(spans, rendering.chunks) : rendering.chunks,
    });
  });

  const spans = Array.from(stackValues(chunks)).toReversed().flat();

  return { data: encodeSpans(document, disjoint(spans)) };
}
