import { again, done, loop } from '../../../../util/loop';
import type { DelimiterRanges, FunctionHeader } from '../../../ast';
import type { Token } from '../../../lexer';
import { isOperator } from '../../../token';
import { createOptionNodeFromToken } from '../../option';
import { advanceState, currentToken } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipTrivia } from '../../state/trivia';
import type { ParseState, ReadTransition } from '../../state/types';
import { createWordNode } from '../../word/single';
import { isFunctionKeyword } from './detect';

type HeaderResult = ReadTransition<{
  readonly header: FunctionHeader;
}>;

type ParenthesesResult = ReadTransition<{
  readonly parentheses: DelimiterRanges | null;
}>;

export function readFunctionHeader(headerStart: ParseState): HeaderResult {
  if (isFunctionKeyword(currentToken(headerStart))) {
    return readFunctionKeywordHeader(headerStart);
  } else {
    return readShCompatibleHeader(headerStart);
  }
}

function readFunctionKeywordHeader(keywordStart: ParseState): HeaderResult {
  const options = readHeaderNodes({
    startState: advanceState(keywordStart),
    accepts: isFunctionOption,
    convert: (token) => createOptionNodeFromToken(token, null),
  });
  const names = readHeaderNodes({
    startState: options.nextState,
    accepts: isHeaderName,
    convert: createWordNode,
  });
  const parens = readOptionalParens(names.nextState);

  return {
    header: {
      form: 'functionKeyword',
      options: options.nodes,
      names: names.nodes,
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

type HeaderNodesResult<Node> = ReadTransition<{ readonly nodes: readonly Node[] }>;

/** ヘッダーの要素を出現順に直接構築し、途中のトークン配列を作らない。 */
function readHeaderNodes<Node>({
  startState,
  accepts,
  convert,
}: {
  readonly startState: ParseState;
  readonly accepts: (token: Token) => boolean;
  readonly convert: (token: Token) => Node;
}): HeaderNodesResult<Node> {
  const nodes: Node[] = [];

  return loop<ParseState, HeaderNodesResult<Node>>(skipTrivia(startState), (cursor) => {
    const token = currentToken(cursor);

    if (!accepts(token)) {
      return done({ nodes, nextState: cursor });
    }

    nodes.push(convert(token));

    return again(skipTrivia(advanceState(cursor)));
  });
}

function readOptionalParens(headerEnd: ParseState): ParenthesesResult {
  const current = skipTrivia(headerEnd);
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

function readCloseParen(openState: ParseState, openParen: Token): ParenthesesResult {
  const closeState = skipTrivia(advanceState(openState));
  const closeParen = currentToken(closeState);

  if (isOperator(closeParen, 'rightParen')) {
    return {
      parentheses: { open: openParen.range, close: closeParen.range },
      nextState: advanceState(closeState),
    };
  } else {
    const diagnosed = addDiagnostic({
      parseState: closeState,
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

function readShCompatibleHeader(nameStart: ParseState): HeaderResult {
  const names = readHeaderNodes({
    startState: nameStart,
    accepts: isHeaderName,
    convert: createWordNode,
  });
  const parens = readOptionalParens(names.nextState);

  return {
    header: {
      form: 'shCompatible',
      names: names.nodes,
      parentheses: parens.parentheses,
    },
    nextState: parens.nextState,
  };
}
