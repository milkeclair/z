import { again, done, loop } from '../../../../util/loop';
import { readAssignmentSyntax } from '../../../../zshGrammar/assignment';
import type { DelimiterRanges, FunctionHeader } from '../../../ast';
import type { Token } from '../../../lexer';
import { isOperator } from '../../../token';
import { bareWordText } from '../../boundary/bareWord';
import { dollarExpansionKind } from '../../boundary/dollarExpansionKind';
import { optionFromToken } from '../../option';
import { tokenCursor } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipTrivia } from '../../state/trivia';
import type { ParseState, ReadTransition } from '../../state/types';
import { createWordNode } from '../../wordSyntax';

type HeaderResult = ReadTransition<{
  readonly header: FunctionHeader;
}>;

type ParenthesesResult = ReadTransition<{
  readonly parentheses: DelimiterRanges | null;
}>;

/** ヘッダーを認識できない場合は入力を消費せず、関数定義以外の解析に任せる。 */
export function readFunctionHeader(headerStart: ParseState): HeaderResult | null {
  if (isFunctionKeyword(tokenCursor(headerStart).token)) {
    return readKeywordHeader(headerStart);
  } else if (hasShHeader(headerStart.source.tokens, headerStart.index)) {
    return readShHeader(headerStart);
  } else {
    return null;
  }
}

function isFunctionKeyword(token: Token): boolean {
  return bareWordText(token) === 'function';
}

/** sh互換のヘッダーは、名前と空の括弧を先読みしてからノードを構築する。 */
function hasShHeader(tokens: readonly Token[], index: number): boolean {
  const start = inlineTokenIndex(tokens, index);
  const afterNames = loop(start, (cursor) => {
    const token = tokens[cursor];

    return token &&
      isHeaderName(token) &&
      !isAssignmentPrefix(token.value) &&
      dollarExpansionKind(tokens, cursor) === null
      ? again(inlineTokenIndex(tokens, cursor + 1))
      : done(cursor);
  });

  return (
    afterNames > start &&
    isOperator(tokens[afterNames], 'leftParen') &&
    isOperator(tokens[inlineTokenIndex(tokens, afterNames + 1)], 'rightParen')
  );
}

function inlineTokenIndex(tokens: readonly Token[], index: number): number {
  return loop(index, (cursor) =>
    tokens[cursor]?.kind === 'whitespace' || tokens[cursor]?.kind === 'continuation'
      ? again(cursor + 1)
      : done(cursor),
  );
}

/** 配列の開始をsh互換の関数ヘッダーから区別する。 */
function isAssignmentPrefix(value: string): boolean {
  if (!value.endsWith('=')) {
    return false;
  }

  const syntax = readAssignmentSyntax(value);

  return syntax !== null && syntax.value.start === value.length;
}

function readKeywordHeader(keywordStart: ParseState): HeaderResult {
  const options = readHeaderNodes({
    startState: tokenCursor(keywordStart).advance(),
    accepts: isFunctionOption,
    convert: (token) => optionFromToken(token, null),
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
    const position = tokenCursor(cursor);
    const token = position.token;

    if (!accepts(token)) {
      return done({ nodes, nextState: cursor });
    }

    nodes.push(convert(token));

    return again(skipTrivia(position.advance()));
  });
}

function readOptionalParens(headerEnd: ParseState): ParenthesesResult {
  const current = skipTrivia(headerEnd);
  const openParen = tokenCursor(current).token;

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
  const closeState = skipTrivia(tokenCursor(openState).advance());
  const closeParen = tokenCursor(closeState).token;

  if (isOperator(closeParen, 'rightParen')) {
    return {
      parentheses: { open: openParen.range, close: closeParen.range },
      nextState: tokenCursor(closeState).advance(),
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

function readShHeader(nameStart: ParseState): HeaderResult {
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
