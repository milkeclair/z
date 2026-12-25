import { again, done, loop } from '../../../../util/loop';
import { type Stack, pushStack, stackValues } from '../../../../util/stack';
import type { DelimiterRanges, FunctionHeader } from '../../../ast';
import type { Token } from '../../../lexer';
import { isOperator } from '../../../token';
import { createOptionNodeFromToken } from '../../option';
import type { ParseState } from '../../state';
import { addDiagnostic, advanceState, currentToken, skipTrivia } from '../../state';
import { createWordNode } from '../../word';
import { isFunctionKeyword } from './detect';

type HeaderResult = {
  readonly header: FunctionHeader;
  readonly state: ParseState;
};

type ParenthesesResult = {
  readonly parentheses: DelimiterRanges | null;
  readonly state: ParseState;
};

export function readFunctionHeader(state: ParseState): HeaderResult {
  if (isFunctionKeyword(currentToken(state))) {
    return readFunctionKeywordHeader(state);
  } else {
    return readShCompatibleHeader(state);
  }
}

function readFunctionKeywordHeader(state: ParseState): HeaderResult {
  const afterKeyword = skipTrivia(advanceState(state));
  const options = readHeaderTokens(afterKeyword, isFunctionOption);
  const names = readHeaderTokens(options.state, isHeaderName);
  const parens = readOptionalParens(names.state);

  return {
    header: {
      form: 'functionKeyword',
      options: options.tokens.map((token) => createOptionNodeFromToken(token, null)),
      names: names.tokens.map(createWordNode),
      parentheses: parens.parentheses,
    },
    state: parens.state,
  };
}

function isFunctionOption(token: Token): boolean {
  return token.kind === 'word' && token.value === '-T';
}

function isHeaderName(token: Token): boolean {
  return token.kind === 'word' && !isFunctionKeyword(token);
}

function readHeaderTokens(
  state: ParseState,
  accepts: (token: Token) => boolean,
): {
  readonly tokens: readonly Token[];
  readonly state: ParseState;
} {
  const initial = { current: skipTrivia(state), tokens: null as Stack<Token> | null };

  return loop<typeof initial, { readonly tokens: readonly Token[]; readonly state: ParseState }>(
    initial,
    (progress) => {
      const token = currentToken(progress.current);

      return accepts(token)
        ? again({
            current: skipTrivia(advanceState(progress.current)),
            tokens: pushStack(token, progress.tokens),
          })
        : done({
            tokens: Array.from(stackValues(progress.tokens)).toReversed(),
            state: progress.current,
          });
    },
  );
}

function readOptionalParens(state: ParseState): ParenthesesResult {
  const current = skipTrivia(state);
  const openParen = currentToken(current);

  if (!isOperator(openParen, 'leftParen')) {
    return {
      parentheses: null,
      state: current,
    };
  } else {
    return readCloseParen(current, openParen);
  }
}

function readCloseParen(state: ParseState, openParen: Token): ParenthesesResult {
  const closeState = skipTrivia(advanceState(state));
  const closeParen = currentToken(closeState);

  if (isOperator(closeParen, 'rightParen')) {
    return {
      parentheses: { open: openParen.range, close: closeParen.range },
      state: advanceState(closeState),
    };
  } else {
    const diagnosed = addDiagnostic({
      state: closeState,
      kind: 'missingClosingParen',
      message: 'Missing closing parenthesis in function definition',
      tokens: [openParen],
    });

    return {
      parentheses: { open: openParen.range, close: null },
      state: diagnosed,
    };
  }
}

function readShCompatibleHeader(state: ParseState): HeaderResult {
  const names = readHeaderTokens(state, isHeaderName);
  const parens = readOptionalParens(names.state);

  return {
    header: {
      form: 'shCompatible',
      names: names.tokens.map(createWordNode),
      parentheses: parens.parentheses,
    },
    state: parens.state,
  };
}
