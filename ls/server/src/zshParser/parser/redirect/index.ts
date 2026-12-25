import { appendItems, collectArray } from '../../../util/collections';
import { again, done, loop } from '../../../util/loop';
import type { HereDocumentNode, RedirectNode, WordNode } from '../../ast';
import type { Token } from '../../lexer';
import { isOperator } from '../../lexer/token';
import { areAdjacentTokens } from '../../source/areAdjacentTokens';
import type { SourceRange } from '../../source/location';
import type { ReadWord } from '../context';
import type { NodeResult, ParseState } from '../state';
import { addDiagnostic, advanceState, currentToken, skipInlineTrivia } from '../state';
import { isProcessSubstitutionStart } from '../word';

type RedirectsReadResult = {
  readonly redirects: readonly RedirectNode[];
  readonly state: ParseState;
};

type RedirectReadResult = NodeResult<RedirectNode> & {
  readonly syntaxEndIndex: number;
};

export function isRedirectStart(state: ParseState): boolean {
  const token = currentToken(state);

  return (
    !isProcessSubstitutionStart(state.source.tokens, state.index) &&
    (isOperator(token, 'redirect') || isFdRedirectStart(state))
  );
}

export function readPostCommandRedirects(
  state: ParseState,
  readWord: ReadWord,
): RedirectsReadResult {
  const initial = { current: state, redirects: collectArray<RedirectNode>() };

  return loop<typeof initial, RedirectsReadResult>(initial, (progress) => {
    const candidate = skipInlineTrivia(progress.current);

    if (!isRedirectStart(candidate)) {
      return done({ redirects: progress.redirects, state: progress.current });
    }

    const result = readRedirectNode(candidate, readWord);

    return again({
      current: result.state,
      redirects: appendItems(progress.redirects, result.node),
    });
  });
}

export function readRedirectNode(state: ParseState, readWord: ReadWord): RedirectReadResult {
  const fd = readRedirectFd(state);
  const operator = fd ? currentToken(advanceState(state)) : currentToken(state);
  const operatorLength = fd ? 2 : 1;
  const afterOperator = skipInlineTrivia(advanceState(state, operatorLength));
  const targetToken = currentToken(afterOperator);

  const operatorValue = fd ? `${fd.value}${operator.value}` : operator.value;

  if (
    targetToken.kind === 'word' ||
    isProcessSubstitutionStart(afterOperator.source.tokens, afterOperator.index)
  ) {
    const target =
      operator.value === '<<' || operator.value === '<<-'
        ? readHereDocumentDelimiter(afterOperator)
        : readWord(afterOperator);
    const nextState = target.state;
    const bodyToken =
      operator.value === '<<' || operator.value === '<<-'
        ? state.source.tokens.find(
            (token) =>
              token.kind === 'hereDocBody' &&
              token.hereDoc.operatorOffset === operator.range.start.offset,
          )
        : undefined;
    const closingToken =
      bodyToken?.kind === 'hereDocBody' && bodyToken.hereDoc.closed
        ? state.source.tokens.find(
            (token) =>
              token.kind === 'hereDocEnd' &&
              token.hereDoc.operatorOffset === operator.range.start.offset,
          )
        : undefined;
    const hereDocument: HereDocumentNode | null =
      bodyToken?.kind === 'hereDocBody'
        ? {
            kind: 'hereDocument',
            range: bodyToken.range,
            raw: bodyToken.value,
            header: {
              delimiter: bodyToken.hereDoc.delimiter,
              quoted: bodyToken.hereDoc.quoted,
              stripTabs: bodyToken.hereDoc.stripTabs,
            },
            close: closingToken?.range ?? null,
          }
        : null;

    return {
      node: {
        kind: 'redirect',
        range: {
          start: (fd ?? operator).range.start,
          end: closingToken?.range.end ?? bodyToken?.range.end ?? target.node.range.end,
        },
        operator: operatorValue,
        target: target.node,
        hereDocument,
      },
      state: nextState,
      syntaxEndIndex: nextState.index,
    };
  } else {
    const diagnosed = addDiagnostic({
      state: afterOperator,
      kind: 'unexpectedToken',
      message: `Missing redirect target after ${operator.value}`,
      tokens: [operator],
    });

    return {
      node: {
        kind: 'redirect',
        range: redirectOperatorRange(fd, operator),
        operator: operatorValue,
        target: null,
        hereDocument: null,
      },
      state: diagnosed,
      syntaxEndIndex: state.index + operatorLength,
    };
  }
}

function readRedirectFd(state: ParseState): Token | null {
  return isFdRedirectStart(state) ? currentToken(state) : null;
}

function isFdRedirectStart(state: ParseState): boolean {
  const token = currentToken(state);
  const next = currentToken(advanceState(state));

  return (
    token.kind === 'word' &&
    isDigits(token.value) &&
    isOperator(next, 'redirect') &&
    areAdjacentTokens(token, next)
  );
}

function redirectOperatorRange(fd: Token | null, operator: Token): SourceRange {
  if (!fd) {
    return operator.range;
  } else {
    return {
      start: fd.range.start,
      end: operator.range.end,
    };
  }
}

function isDigits(value: string): boolean {
  return value.length > 0 && [...value].every(isAsciiDigit);
}

function isAsciiDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

function readHereDocumentDelimiter(state: ParseState): NodeResult<WordNode> {
  const token = currentToken(state);

  return {
    node: {
      kind: 'word',
      range: token.range,
      raw: token.value,
      quoteKind: token.kind === 'word' ? token.quoteKind : 'none',
      parts: [{ kind: 'stringLiteral', range: token.range, value: token.value }],
    },
    state: advanceState(state),
  };
}
