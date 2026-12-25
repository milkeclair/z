import type { HereDocMetadata } from '../hereDocument';

export type OperatorKind =
  | 'leftParen'
  | 'rightParen'
  | 'leftBrace'
  | 'rightBrace'
  | 'semicolon'
  | 'doubleSemicolon'
  | 'caseFallthrough'
  | 'caseContinue'
  | 'andIf'
  | 'orIf'
  | 'pipe'
  | 'pipeErr'
  | 'background'
  | 'backgroundPipe'
  | 'backgroundBang'
  | 'redirect'
  | 'conditionStart'
  | 'conditionEnd'
  | 'arithmeticStart'
  | 'arithmeticEnd';

export type QuoteKind =
  'none' | 'single' | 'double' | 'dollarSingle' | 'backtick' | 'backslash' | 'mixed';

export type SourcePosition = {
  readonly offset: number;
  readonly line: number;
  readonly character: number;
};

export type SourceRange = {
  readonly start: SourcePosition;
  readonly end: SourcePosition;
};

type TokenText = {
  readonly value: string;
  readonly sourceFile: string;
  readonly range: SourceRange;
};

type WordToken = TokenText & {
  readonly kind: 'word';
  readonly quoteKind: QuoteKind;
};

type OperatorToken<Kind extends OperatorKind = OperatorKind> = TokenText & {
  readonly kind: 'operator';
  readonly operatorKind: Kind;
};

type HereDocumentToken = TokenText & {
  readonly kind: 'hereDocBody' | 'hereDocEnd';
  readonly hereDoc: HereDocMetadata;
};

type PlainToken = TokenText & {
  readonly kind: 'comment' | 'whitespace' | 'newline' | 'continuation' | 'eof';
};

/** 種類ごとに有効な情報だけを持ち、単語の引用状態・演算子・here-documentの情報を区別する。 */
export type Token = WordToken | OperatorToken | HereDocumentToken | PlainToken;

export type TokenizeOptions = {
  readonly sourceFile?: string;
};

/** 種類と演算子の両方を確認して、適切なトークンに絞る。 */
export function isOperator<Kind extends OperatorKind>(
  token: Token | null | undefined,
  kind: Kind,
): token is OperatorToken<Kind> {
  return token?.kind === 'operator' && token.operatorKind === kind;
}
