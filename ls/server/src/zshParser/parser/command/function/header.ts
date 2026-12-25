import { again, done, loop } from '../../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../../util/stack';
import type { DelimiterRanges, FunctionHeader } from '../../../ast';
import type { Token } from '../../../lexer';
import { isOperator } from '../../../token';
import { createOptionNodeFromToken } from '../../option';
import type { ParseState, ReadTransition } from '../../state';
import { addDiagnostic, advanceState, currentToken, skipTrivia } from '../../state';
import { createWordNode } from '../../word';
import { isFunctionKeyword } from './detect';

type HeaderResult = ReadTransition<{
  readonly header: FunctionHeader;
}>;

type ParenthesesResult = ReadTransition<{
  readonly parentheses: DelimiterRanges | null;
}>;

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
  const names = readHeaderTokens(options.nextState, isHeaderName);
  const parens = readOptionalParens(names.nextState);

  return {
    header: {
      form: 'functionKeyword',
      options: options.tokens.map((token) => createOptionNodeFromToken(token, null)),
      names: names.tokens.map(createWordNode),
      parentheses: parens.parentheses,
    },
    nextState: parens.nextState,
  };
}

function isFunctionOption(token: Token): boolean {
  return token.kind === 'word' && token.value === '-T';
}

function isHeaderName(token: Token): boolean {
  return token.kind === 'word' && !isFunctionKeyword(token);
}

type HeaderTokensResult = ReadTransition<{ readonly tokens: readonly Token[] }>;

function readHeaderTokens(
  state: ParseState,
  accepts: (token: Token) => boolean,
): HeaderTokensResult {
  const initial = { current: skipTrivia(state), tokens: null as Stack<Token> | null };

  return loop<typeof initial, HeaderTokensResult>(initial, (progress) => {
    const token = currentToken(progress.current);

    return accepts(token)
      ? again({
          current: skipTrivia(advanceState(progress.current)),
          tokens: pushStack(token, progress.tokens),
        })
      : done({
          tokens: Array.from(stackValues(progress.tokens)).toReversed(),
          nextState: progress.current,
        });
  });
}

function readOptionalParens(state: ParseState): ParenthesesResult {
  const current = skipTrivia(state);
  const openParen = currentToken(current);

  if (!isOperator(openParen, 'leftParen')) {
    return {
      parentheses: null,
      nextState: current,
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
      nextState: advanceState(closeState),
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
      nextState: diagnosed,
    };
  }
}

function readShCompatibleHeader(state: ParseState): HeaderResult {
  const names = readHeaderTokens(state, isHeaderName);
  const parens = readOptionalParens(names.nextState);

  return {
    header: {
      form: 'shCompatible',
      names: names.tokens.map(createWordNode),
      parentheses: parens.parentheses,
    },
    nextState: parens.nextState,
  };
}
