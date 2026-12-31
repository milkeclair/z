import type { Token } from '../../lexer';

type HereDocumentToken = Extract<Token, { kind: 'hereDocBody' | 'hereDocEnd' }>;

type HereDocumentPosition = {
  readonly body?: number;
  readonly closing?: number;
};

export type HereDocumentIndex = (
  tokens: readonly Token[],
  operatorOffset: number,
) => { readonly body?: HereDocumentToken; readonly closing?: HereDocumentToken };

const emptyHereDocuments: HereDocumentIndex = () => ({});

/** 本体・終端の字句を演算子の位置で結び、個々のredirectで字句列を再探索しない。 */
export function indexHereDocuments(tokens: readonly Token[]): HereDocumentIndex {
  if (!tokens.some((token) => token.kind === 'hereDocBody' || token.kind === 'hereDocEnd')) {
    return emptyHereDocuments;
  }

  const positions = new Map<number, HereDocumentPosition>();

  for (const [index, token] of tokens.entries()) {
    if (token.kind !== 'hereDocBody' && token.kind !== 'hereDocEnd') {
      continue;
    }

    const offset = token.hereDoc.operatorOffset;
    const previous = positions.get(offset);
    positions.set(offset, {
      body: previous?.body ?? (token.kind === 'hereDocBody' ? index : undefined),
      closing: previous?.closing ?? (token.kind === 'hereDocEnd' ? index : undefined),
    });
  }

  return (current, offset) =>
    hereDocumentTokens({ tokens: current, offset, entry: positions.get(offset) });
}

/** 途中入力の回復で字句列が短縮されても、現在の入力に存在する字句だけを返す。 */
function hereDocumentTokens({
  tokens,
  offset,
  entry,
}: {
  readonly tokens: readonly Token[];
  readonly offset: number;
  readonly entry?: HereDocumentPosition;
}) {
  const body = entry?.body === undefined ? undefined : tokens[entry.body];
  const closing = entry?.closing === undefined ? undefined : tokens[entry.closing];

  if (body?.kind !== 'hereDocBody' || body.hereDoc.operatorOffset !== offset) {
    return {};
  }

  return {
    body,
    closing:
      body.hereDoc.closed &&
      closing?.kind === 'hereDocEnd' &&
      closing.hereDoc.operatorOffset === offset
        ? closing
        : undefined,
  };
}
