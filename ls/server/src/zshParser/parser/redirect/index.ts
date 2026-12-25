import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import { readDecimal } from '../../../zshGrammar/decimal';
import type { HereDocumentNode, RedirectNode, WordNode } from '../../ast';
import type { Token } from '../../lexer';
import { areAdjacentTokens } from '../../source/areAdjacentTokens';
import type { SourceRange } from '../../source/location';
import { isOperator } from '../../token';
import { isProcessSubstitutionStart } from '../boundary/processSubstitutionStart';
import type { ReadWord, RedirectOwner } from '../readers';
import { advanceState, currentToken } from '../state/cursor';
import { addDiagnostic } from '../state/diagnostic';
import { readHereDocumentTokens } from '../state/hereDocuments';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../state/types';

type RedirectsReadResult = ReadTransition<{
  readonly redirects: readonly RedirectNode[];
}>;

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

export function readPostCommandRedirects({
  startState,
  readWord,
  owner,
}: ReadInput<{
  readonly readWord: ReadWord;
  readonly owner: RedirectOwner;
}>): RedirectsReadResult {
  if (owner === 'enclosing') {
    return { nextState: startState, redirects: [] };
  }

  const initial: { readonly current: ParseState; readonly redirects: Stack<RedirectNode> | null } =
    { current: startState, redirects: null };

  return loop<typeof initial, RedirectsReadResult>(initial, (progress) => {
    const candidate = skipTrivia(progress.current, 'inline');

    if (!isRedirectStart(candidate)) {
      return done({
        redirects: Array.from(stackValues(progress.redirects)).toReversed(),
        nextState: progress.current,
      });
    }

    const result = readRedirectNode(candidate, readWord);

    return again({
      current: result.nextState,
      redirects: pushStack(result.node, progress.redirects),
    });
  });
}

export function readRedirectNode(state: ParseState, readWord: ReadWord): RedirectReadResult {
  const fd = readRedirectFd(state);
  const operator = fd ? currentToken(advanceState(state)) : currentToken(state);
  const operatorLength = fd ? 2 : 1;
  const afterOperator = skipTrivia(advanceState(state, operatorLength), 'inline');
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
    const nextState = target.nextState;
    const documentTokens =
      operator.value === '<<' || operator.value === '<<-'
        ? readHereDocumentTokens(state.source, operator.range.start.offset)
        : {};
    const { body: bodyToken, closing: closingToken } = documentTokens;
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
      nextState: nextState,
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
      nextState: diagnosed,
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
    readDecimal(token.value) === token.value.length &&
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
    nextState: advanceState(state),
  };
}
