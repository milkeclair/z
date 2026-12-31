import type { SemanticTokens } from 'vscode-languageserver/node';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import type { CodeProgram } from '../embeddedCode/program';
import { disjoint } from './semanticTokens/disjoint';
import { encodeSpans } from './semanticTokens/encode';
import { programSpans } from './semanticTokens/spans';
import { MAX_HIGHLIGHT_SPANS, type Span } from './semanticTokens/types';

/** 解析済みのコード引数だけを色分けし、標準semantic token形式へ変換する。 */
export function zSemanticTokens({
  document,
  programs,
}: {
  readonly document: TextDocument | undefined;
  readonly programs: readonly CodeProgram[];
}): SemanticTokens {
  if (!document || programs.length === 0) {
    return encodeSpans();
  }

  const spans: Span[] = [];

  for (const program of programs) {
    const remaining = MAX_HIGHLIGHT_SPANS - spans.length;

    if (remaining <= 0) {
      break;
    }

    for (const span of programSpans(program, remaining)) {
      spans.push(span);
    }
  }

  return encodeSpans({ document, spans: disjoint(spans) });
}
