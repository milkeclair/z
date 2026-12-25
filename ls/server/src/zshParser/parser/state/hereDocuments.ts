import type { Token } from '../../lexer';

type HereDocumentToken = Extract<Token, { kind: 'hereDocBody' | 'hereDocEnd' }>;

type HereDocumentEntry = {
  readonly index: number;
  readonly token: HereDocumentToken;
};

type HereDocumentPosition = {
  readonly body?: number;
  readonly closing?: number;
};

export type HereDocumentIndex = ReadonlyMap<number, HereDocumentPosition>;

const emptyHereDocuments: HereDocumentIndex = new Map();

function* hereDocumentEntries(tokens: readonly Token[]): Generator<HereDocumentEntry> {
  for (const [index, token] of tokens.entries()) {
    if (token.kind === 'hereDocBody' || token.kind === 'hereDocEnd') {
      yield { index, token };
    }
  }
}

/** 本体・終端の字句を演算子の位置で結び、個々のredirectで字句列を再探索しない。 */
export function createHereDocumentIndex(tokens: readonly Token[]): HereDocumentIndex {
  if (!tokens.some((token) => token.kind === 'hereDocBody' || token.kind === 'hereDocEnd')) {
    return emptyHereDocuments;
  }

  const groups = Map.groupBy(
    hereDocumentEntries(tokens),
    ({ token }) => token.hereDoc.operatorOffset,
  );

  return new Map(
    Array.from(groups, ([offset, entries]) => [
      offset,
      {
        body: entries.find(({ token }) => token.kind === 'hereDocBody')?.index,
        closing: entries.find(({ token }) => token.kind === 'hereDocEnd')?.index,
      },
    ]),
  );
}

type HereDocumentSource = {
  readonly tokens: readonly Token[];
  readonly hereDocuments: HereDocumentIndex;
};

/** 途中入力の回復で字句列が短縮されても、現在の入力に存在する字句だけを返す。 */
export function readHereDocumentTokens(
  source: HereDocumentSource,
  operatorOffset: number,
): {
  readonly body?: HereDocumentToken;
  readonly closing?: HereDocumentToken;
} {
  const entry = source.hereDocuments.get(operatorOffset);
  const body = entry?.body === undefined ? undefined : source.tokens[entry.body];
  const closing = entry?.closing === undefined ? undefined : source.tokens[entry.closing];

  if (body?.kind !== 'hereDocBody' || body.hereDoc.operatorOffset !== operatorOffset) {
    return {};
  }

  return {
    body,
    closing:
      body.hereDoc.closed &&
      closing?.kind === 'hereDocEnd' &&
      closing.hereDoc.operatorOffset === operatorOffset
        ? closing
        : undefined,
  };
}
