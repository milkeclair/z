import { readDecimal } from '../../../zshGrammar/decimal';
import type { HereDocumentNode, RedirectNode, WordNode } from '../../ast';
import type { Token } from '../../lexer';
import { areAdjacentTokens } from '../../source/areAdjacentTokens';
import type { SourceRange } from '../../source/location';
import { isOperator } from '../../token';
import { startsProcessSubstitution } from '../boundary/processSubstitutionStart';
import { startsWord } from '../boundary/wordStart';
import type { ReadWord } from '../readers';
import { tokenCursor } from '../state/cursor';
import { addDiagnostic } from '../state/diagnostic';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ParseState } from '../state/types';

export type RedirectReadResult = NodeResult<RedirectNode> & {
  readonly syntaxEndIndex: number;
};

type RedirectPrefix = {
  readonly operator: Token;
  readonly range: SourceRange;
  readonly value: string;
  readonly afterOperator: ParseState;
  readonly endIndex: number;
};

/** ファイル記述子を含む演算子の原文範囲と、その直後の解析位置を確定する。 */
function readRedirectPrefix(cursor: ParseState): RedirectPrefix | null {
  const position = tokenCursor(cursor);
  const token = position.token;

  if (startsProcessSubstitution(cursor.source.tokens, cursor.index)) {
    return null;
  }

  const next = cursor.source.tokens[cursor.index + 1];
  const fd =
    token.kind === 'word' &&
    isOperator(next, 'redirect') &&
    areAdjacentTokens(token, next) &&
    readDecimal(token.value) === token.value.length
      ? token
      : null;
  const operator = fd ? next : token;

  if (!isOperator(operator, 'redirect')) {
    return null;
  }

  const width = fd ? 2 : 1;

  return {
    operator,
    value: fd ? `${fd.value}${operator.value}` : operator.value,
    range: fd ? { start: fd.range.start, end: operator.range.end } : operator.range,
    afterOperator: skipTrivia(position.advance(width), 'inline'),
    endIndex: cursor.index + width,
  };
}

/** 終端語に対応する本文と終了位置は、構文上の語とは独立して取得する。 */
function readHereDoc(
  source: Pick<ParseState['source'], 'tokens' | 'hereDocuments'>,
  operatorOffset: number,
): HereDocumentNode | null {
  const { body, closing } = source.hereDocuments(source.tokens, operatorOffset);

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

/** リダイレクトの開始を認識し、見つかった場合だけ対象と本文を解析する。 */
export function readRedirectNode(
  cursor: ParseState,
  readWord: ReadWord,
): RedirectReadResult | null {
  const prefix = readRedirectPrefix(cursor);

  if (!prefix) {
    return null;
  }

  const { operator, afterOperator } = prefix;

  if (startsWord(afterOperator.source.tokens, afterOperator.index)) {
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

function readDelimiter(cursor: ParseState): NodeResult<WordNode> {
  const position = tokenCursor(cursor);
  const token = position.token;

  return {
    node: {
      kind: 'word',
      range: token.range,
      raw: token.value,
      quoteKind: token.kind === 'word' ? token.quoteKind : 'none',
      parts: [{ kind: 'stringLiteral', range: token.range, value: token.value }],
    },
    nextState: position.advance(),
  };
}
