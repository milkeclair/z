import { describe, expect, test } from 'vitest';
import { tokenize } from './helper';

function operatorTokens(input: string) {
  const result = tokenize(input);

  expect(result.diagnostics).toEqual([]);

  return result.tokens.filter((token) => token.kind !== 'whitespace' && token.kind !== 'eof');
}

describe('Lexer.tokenize', () => {
  describe('演算子を読み取る場合', () => {
    test('定義済みoperatorをすべてトークン化する', () => {
      expect(
        operatorTokens(
          '&>> <<< <<- && || |& &| &! ;; ;& ;| [[ ]] (( )) >> << >| <> <& >& &> ( ) { } ; | & < >',
        ),
      ).toMatchObject([
        { kind: 'operator', value: '&>>', operatorKind: 'redirect' },
        { kind: 'operator', value: '<<<', operatorKind: 'redirect' },
        { kind: 'operator', value: '<<-', operatorKind: 'redirect' },
        { kind: 'operator', value: '&&', operatorKind: 'andIf' },
        { kind: 'operator', value: '||', operatorKind: 'orIf' },
        { kind: 'operator', value: '|&', operatorKind: 'pipeErr' },
        { kind: 'operator', value: '&|', operatorKind: 'backgroundPipe' },
        { kind: 'operator', value: '&!', operatorKind: 'backgroundBang' },
        { kind: 'operator', value: ';;', operatorKind: 'doubleSemicolon' },
        { kind: 'operator', value: ';&', operatorKind: 'caseFallthrough' },
        { kind: 'operator', value: ';|', operatorKind: 'caseContinue' },
        { kind: 'operator', value: '[[', operatorKind: 'conditionStart' },
        { kind: 'operator', value: ']]', operatorKind: 'conditionEnd' },
        { kind: 'operator', value: '((', operatorKind: 'arithmeticStart' },
        { kind: 'operator', value: '))', operatorKind: 'arithmeticEnd' },
        { kind: 'operator', value: '>>', operatorKind: 'redirect' },
        { kind: 'operator', value: '<<', operatorKind: 'redirect' },
        { kind: 'operator', value: '>|', operatorKind: 'redirect' },
        { kind: 'operator', value: '<>', operatorKind: 'redirect' },
        { kind: 'operator', value: '<&', operatorKind: 'redirect' },
        { kind: 'operator', value: '>&', operatorKind: 'redirect' },
        { kind: 'operator', value: '&>', operatorKind: 'redirect' },
        { kind: 'operator', value: '(', operatorKind: 'leftParen' },
        { kind: 'operator', value: ')', operatorKind: 'rightParen' },
        { kind: 'operator', value: '{', operatorKind: 'leftBrace' },
        { kind: 'operator', value: '}', operatorKind: 'rightBrace' },
        { kind: 'operator', value: ';', operatorKind: 'semicolon' },
        { kind: 'operator', value: '|', operatorKind: 'pipe' },
        { kind: 'operator', value: '&', operatorKind: 'background' },
        { kind: 'operator', value: '<', operatorKind: 'redirect' },
        { kind: 'operator', value: '>', operatorKind: 'redirect' },
      ]);
    });

    test('ドル記号がない場合の行継続を挟む丸括弧は別々の演算子とする', () => {
      const tokens = operatorTokens('(\\\n(1+2))');

      expect(tokens).toMatchObject([
        { kind: 'operator', value: '(', operatorKind: 'leftParen' },
        { kind: 'continuation' },
        { kind: 'operator', value: '(', operatorKind: 'leftParen' },
        { kind: 'word', value: '1+2' },
        { kind: 'operator', value: ')', operatorKind: 'rightParen' },
        { kind: 'operator', value: ')', operatorKind: 'rightParen' },
      ]);
    });

    test('重なり合うoperatorは最長一致で読む', () => {
      expect(operatorTokens('&>> &> &| & <<< <<- << ;; ;& ;| && || |& (( (')).toMatchObject([
        { kind: 'operator', value: '&>>', operatorKind: 'redirect' },
        { kind: 'operator', value: '&>', operatorKind: 'redirect' },
        { kind: 'operator', value: '&|', operatorKind: 'backgroundPipe' },
        { kind: 'operator', value: '&', operatorKind: 'background' },
        { kind: 'operator', value: '<<<', operatorKind: 'redirect' },
        { kind: 'operator', value: '<<-', operatorKind: 'redirect' },
        { kind: 'operator', value: '<<', operatorKind: 'redirect' },
        { kind: 'operator', value: ';;', operatorKind: 'doubleSemicolon' },
        { kind: 'operator', value: ';&', operatorKind: 'caseFallthrough' },
        { kind: 'operator', value: ';|', operatorKind: 'caseContinue' },
        { kind: 'operator', value: '&&', operatorKind: 'andIf' },
        { kind: 'operator', value: '||', operatorKind: 'orIf' },
        { kind: 'operator', value: '|&', operatorKind: 'pipeErr' },
        { kind: 'operator', value: '((', operatorKind: 'arithmeticStart' },
        { kind: 'operator', value: '(', operatorKind: 'leftParen' },
      ]);
    });
  });
});
