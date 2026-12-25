import type { TextDocument } from 'vscode-languageserver-textdocument';
import { codeTokenTypes } from '../../protocol/semanticTokenTypes';
import { again, done, loop } from '../../util/loop';
import { produce } from '../../util/produce';
import { MAX_HIGHLIGHT_SPANS, type Span } from './types';

const SEMANTIC_TOKEN_WIDTH = 5;

type Encoded = {
  readonly lastLine: number;
  readonly lastCharacter: number;
};

function encodeSpan(
  {
    document,
    content,
    encodedTokens,
  }: {
    readonly document: TextDocument;
    readonly content: string;
    readonly encodedTokens: number[];
  },
  { span, initial }: { readonly span: Span; readonly initial: Encoded },
): Encoded {
  return loop<
    {
      readonly offset: number;
      readonly encoded: Encoded;
    },
    Encoded
  >({ offset: span.start, encoded: initial }, (spanProgress) => {
    const { offset, encoded } = spanProgress;

    if (offset >= span.end) {
      return done(encoded);
    }

    const start = document.positionAt(offset);
    const next = document.offsetAt({ line: start.line + 1, character: 0 });
    const end = loop(Math.min(span.end, next), (end) =>
      end > offset && (content[end - 1] === '\n' || content[end - 1] === '\r')
        ? again(end - 1)
        : done(end),
    );

    if (end > offset) {
      encodedTokens.push(
        start.line - encoded.lastLine,
        start.line === encoded.lastLine ? start.character - encoded.lastCharacter : start.character,
        end - offset,
        codeTokenTypes.indexOf(span.type),
        0,
      );
    }

    const result =
      end > offset ? { lastLine: start.line, lastCharacter: start.character } : encoded;

    return encodedTokens.length >= MAX_HIGHLIGHT_SPANS * SEMANTIC_TOKEN_WIDTH ||
      next <= offset ||
      next >= span.end
      ? done(result)
      : again({ offset: next, encoded: result });
  });
}

export function encodeSpans(document: TextDocument, spans: readonly Span[]): readonly number[] {
  const content = document.getText();

  return produce<readonly number[]>([], (encodedTokens) => {
    const initial = { index: 0, encoded: { lastLine: 0, lastCharacter: 0 } };

    loop<typeof initial, void>(initial, (encodingProgress) => {
      const span = spans[encodingProgress.index];

      if (!span || encodedTokens.length >= MAX_HIGHLIGHT_SPANS * SEMANTIC_TOKEN_WIDTH) {
        return done(undefined);
      }

      return again({
        index: encodingProgress.index + 1,
        encoded: encodeSpan(
          { document, content, encodedTokens },
          { span, initial: encodingProgress.encoded },
        ),
      });
    });
  });
}
