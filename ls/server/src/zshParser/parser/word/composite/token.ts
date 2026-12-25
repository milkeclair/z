import { again, done, loop } from '../../../../util/loop';
import type { Token } from '../../../lexer';
import { areAdjacentTokens } from '../../../source/areAdjacentTokens';
import { findDelimitedTokenEnd } from '../../../source/delimitedTokenEnd';
import type { TokenTextSource } from '../../../source/tokenTextIndex';
import { isOperator } from '../../../token';
import { isProcessSubstitutionStart } from '../../boundary/processSubstitutionStart';
import { expansionEndAfterWord } from './expansion';

type TokenReadResult = {
  readonly tokens: readonly Token[];
  readonly nextIndex: number;
};

type TokenSegment = {
  readonly nextIndex: number;
  readonly finished?: true;
};

function readWordSegment(source: TokenTextSource, index: number): TokenSegment | null {
  const { tokens } = source;
  const token = tokens[index];

  if (!token) {
    return null;
  }

  if (isProcessSubstitutionStart(tokens, index)) {
    const end =
      findDelimitedTokenEnd({
        source,
        index: index + 1,
        kind: 'paren',
      }) ?? Math.max(index + 1, tokens.length - 2);

    return { nextIndex: end + 1 };
  }

  if (isOperator(token, 'leftParen')) {
    const end = findDelimitedTokenEnd({
      source,
      index,
      kind: 'paren',
    });

    return end === null ? null : { nextIndex: end + 1 };
  }

  if (token.kind !== 'word') {
    return null;
  }

  return readWordTail({ source, index, token });
}

function wordSuffixKind(
  value: string,
  next: Token,
): 'brace' | 'arrayParen' | 'patternParen' | null {
  if (isOperator(next, 'leftBrace')) {
    return 'brace';
  }

  if (isOperator(next, 'leftParen')) {
    return value.endsWith('=') ? 'arrayParen' : 'patternParen';
  }

  return null;
}

function readWordTail({
  source,
  index,
  token,
}: {
  readonly source: TokenTextSource;
  readonly index: number;
  readonly token: Extract<Token, { readonly kind: 'word' }>;
}): TokenSegment {
  const expansionEnd = expansionEndAfterWord(source, index);
  const next = source.tokens[index + 1];

  if (expansionEnd !== null) {
    return { nextIndex: expansionEnd + 1 };
  }

  if (!next || !areAdjacentTokens(token, next)) {
    return { nextIndex: index + 1 };
  }

  const kind = wordSuffixKind(token.value, next);

  if (kind) {
    const end = findDelimitedTokenEnd({ source, index: index + 1, kind });

    return end === null ? { nextIndex: index + 1, finished: true } : { nextIndex: end + 1 };
  }

  return { nextIndex: isOperator(next, 'conditionEnd') ? index + 2 : index + 1 };
}

/** 隣接する単語区間の終端を特定し、最後に連続する字句列を一度だけ取得する。 */
export function readWordTokens({
  source,
  index,
}: {
  readonly source: TokenTextSource;
  readonly index: number;
}): TokenReadResult {
  const { tokens } = source;
  const nextIndex = loop<number, number>(index, (current) => {
    const segment = readWordSegment(source, current);

    if (!segment) {
      return done(current);
    }

    const previous = tokens[segment.nextIndex - 1];
    const next = tokens[segment.nextIndex];
    const adjacent = previous && next && areAdjacentTokens(previous, next);
    const continued =
      next?.kind === 'word' || isProcessSubstitutionStart(tokens, segment.nextIndex);

    return !segment.finished && adjacent && continued
      ? again(segment.nextIndex)
      : done(segment.nextIndex);
  });

  return { tokens: tokens.slice(index, nextIndex), nextIndex };
}
