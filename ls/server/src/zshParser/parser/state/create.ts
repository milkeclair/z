import type { Token } from '../../lexer';
import type { SourcePosition } from '../../source/location';
import { ZeroPosition } from '../../source/location';
import { createTokenTextIndex } from '../../source/tokenTextIndex';
import { createCommentContext } from '../comment';
import { createHereDocumentIndex } from './hereDocuments';
import { DefaultNestingLimit } from './nesting';
import type { ParseState, ParseStateOptions } from './types';

const Empty = '';

export function createParseState(
  tokens: readonly Token[],
  options: ParseStateOptions = {},
): ParseState {
  const nesting = options.nesting ?? { depth: 0, limit: DefaultNestingLimit };

  if (
    !Number.isSafeInteger(nesting.depth) ||
    nesting.depth < 0 ||
    !Number.isSafeInteger(nesting.limit) ||
    nesting.limit < 1
  ) {
    throw new RangeError(
      'Parser nesting depth and limit must be non-negative/positive safe integers',
    );
  }

  const sourceFile = options.sourceFile ?? tokens[0]?.sourceFile ?? Empty;
  const normalized = normalizeTokens(tokens, sourceFile);
  const eof = normalized[normalized.length - 1] ?? createEofToken(sourceFile, ZeroPosition);

  return {
    source: {
      tokens: normalized,
      sourceFile,
      eof,
      hereDocuments: createHereDocumentIndex(normalized),
      tokenText: createTokenTextIndex(normalized),
    },
    index: 0,
    nesting,
    stopped: false,
    observations: {
      comments: createCommentContext(normalized, options.comments),
      diagnostics: null,
    },
  };
}

function normalizeTokens(tokens: readonly Token[], sourceFile: string): readonly Token[] {
  const last = tokens[tokens.length - 1];

  if (last?.kind === 'eof') {
    return tokens;
  } else {
    return [...tokens, createEofToken(sourceFile, last?.range.end ?? ZeroPosition)];
  }
}

function createEofToken(sourceFile: string, position: SourcePosition): Token {
  return {
    kind: 'eof',
    value: Empty,
    sourceFile,
    range: {
      start: position,
      end: position,
    },
  };
}
