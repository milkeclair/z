import { type SemanticTokens, SemanticTokensBuilder } from 'vscode-languageserver/node';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import { codeTokenTypes } from '../../protocol/semanticTokenTypes';
import { again, done, loop } from '../../util/loop';
import { MAX_HIGHLIGHT_SPANS, type Span } from './types';

/** 物理行ごとに改行を除いたUTF-16区間を返す。 */
function* segments(document: TextDocument, spans: readonly Span[]) {
  const content = document.getText();

  for (const span of spans) {
    const cursor = { offset: span.start };

    while (cursor.offset < span.end) {
      const { offset } = cursor;
      const start = document.positionAt(offset);
      const next = document.offsetAt({ line: start.line + 1, character: 0 });
      const end = loop(Math.min(span.end, next), (end) =>
        end > offset && (content[end - 1] === '\n' || content[end - 1] === '\r')
          ? again(end - 1)
          : done(end),
      );

      if (end > offset) {
        yield { start, length: end - offset, type: span.type };
      }

      if (next <= offset) {
        break;
      }

      cursor.offset = next;
    }
  }
}

/** 全文応答のみを扱うため、差分更新用の識別子は送信しない。 */
export function encodeSpans(input?: {
  readonly document: TextDocument;
  readonly spans: readonly Span[];
}): SemanticTokens {
  const builder = new SemanticTokensBuilder();

  if (input) {
    for (const { start, length, type } of segments(input.document, input.spans).take(
      MAX_HIGHLIGHT_SPANS,
    )) {
      builder.push(start.line, start.character, length, codeTokenTypes.indexOf(type), 0);
    }
  }

  const { resultId: _resultId, ...tokens } = builder.build();

  return tokens;
}
