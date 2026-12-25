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

export function isRedirectStart(cursor: ParseState): boolean {
  const token = currentToken(cursor);

  return (
    !isProcessSubstitutionStart(cursor.source.tokens, cursor.index) &&
    (isOperator(token, 'redirect') || startsFdRedirect(cursor))
  );
}

export function readTrailingRedirects({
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

type RedirectPrefix = {
  readonly operator: Token;
  readonly range: SourceRange;
  readonly value: string;
  readonly afterOperator: ParseState;
  readonly endIndex: number;
};

/** ファイル記述子を含む演算子の原文範囲と、その直後の解析位置を確定する。 */
function readRedirectPrefix(cursor: ParseState): RedirectPrefix {
  const fd = startsFdRedirect(cursor) ? currentToken(cursor) : null;
  const operator = fd ? currentToken(advanceState(cursor)) : currentToken(cursor);
  const width = fd ? 2 : 1;

  return {
    operator,
    value: fd ? `${fd.value}${operator.value}` : operator.value,
    range: fd ? { start: fd.range.start, end: operator.range.end } : operator.range,
    afterOperator: skipTrivia(advanceState(cursor, width), 'inline'),
    endIndex: cursor.index + width,
  };
}

/** 終端語に対応する本文と終了位置は、構文上の語とは独立して取得する。 */
function readHereDoc(
  source: ParseState['source'],
  operatorOffset: number,
): HereDocumentNode | null {
  const { body, closing } = readHereDocumentTokens(source, operatorOffset);

  return body?.kind === 'hereDocBody'
    ? {
        kind: 'hereDocument',
        range: body.range,
        raw: body.value,
        header: {
          delimiter: body.hereDoc.delimiter,
          quoted: body.hereDoc.quoted,
          stripTabs: body.hereDoc.stripTabs,
        },
        close: closing?.range ?? null,
      }
    : null;
}

export function readRedirectNode(cursor: ParseState, readWord: ReadWord): RedirectReadResult {
  const prefix = readRedirectPrefix(cursor);
  const { operator, afterOperator } = prefix;
  const targetToken = currentToken(afterOperator);

  if (
    targetToken.kind === 'word' ||
    isProcessSubstitutionStart(afterOperator.source.tokens, afterOperator.index)
  ) {
    const isHereDoc = operator.value === '<<' || operator.value === '<<-';
    const target = isHereDoc ? readDelimiter(afterOperator) : readWord(afterOperator);
    const hereDocument = isHereDoc ? readHereDoc(cursor.source, operator.range.start.offset) : null;

    return {
      node: {
        kind: 'redirect',
        range: {
          start: prefix.range.start,
          end: hereDocument?.close?.end ?? hereDocument?.range.end ?? target.node.range.end,
        },
        operator: prefix.value,
        target: target.node,
        hereDocument,
      },
      nextState: target.nextState,
      syntaxEndIndex: target.nextState.index,
    };
  } else {
    const diagnosed = addDiagnostic({
      parseState: afterOperator,
      kind: 'unexpectedToken',
      message: `Missing redirect target after ${operator.value}`,
      tokens: [operator],
    });

    return {
      node: {
        kind: 'redirect',
        range: prefix.range,
        operator: prefix.value,
        target: null,
        hereDocument: null,
      },
      nextState: diagnosed,
      syntaxEndIndex: prefix.endIndex,
    };
  }
}

function startsFdRedirect(cursor: ParseState): boolean {
  const token = currentToken(cursor);
  const next = currentToken(advanceState(cursor));

  return (
    token.kind === 'word' &&
    readDecimal(token.value) === token.value.length &&
    isOperator(next, 'redirect') &&
    areAdjacentTokens(token, next)
  );
}

function readDelimiter(cursor: ParseState): NodeResult<WordNode> {
  const token = currentToken(cursor);

  return {
    node: {
      kind: 'word',
      range: token.range,
      raw: token.value,
      quoteKind: token.kind === 'word' ? token.quoteKind : 'none',
      parts: [{ kind: 'stringLiteral', range: token.range, value: token.value }],
    },
    nextState: advanceState(cursor),
  };
}
