import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../src/zshParser/lexer';
import { closingTokenIndex } from '../../../src/zshParser/source/closingTokenIndex';
import { indexTokenText } from '../../../src/zshParser/source/tokenTextIndex';

describe('closingTokenIndex', () => {
  describe('対応する区切りを字句列から得る場合', () => {
    test('条件内の引用された終端記号を読み飛ばす', () => {
      const { tokens } = Lexer.tokenize('[[ x = "]]" ]] next');
      const source = { tokens, tokenText: indexTokenText(tokens) };
      const end = closingTokenIndex({ source, index: 0, kind: 'condition' });

      expect(end).not.toBeNull();

      if (end === null) {
        throw new Error('condition end required');
      }

      expect(tokens[end]).toMatchObject({
        kind: 'operator',
        operatorKind: 'conditionEnd',
        range: { start: { offset: '[[ x = "]]" '.length } },
      });
    });

    test('回復用の末尾より後ろにある元の閉じ括弧を使用しない', () => {
      const { tokens } = Lexer.tokenize('(( i + 1 )) next');
      const tokenText = indexTokenText(tokens);
      const closing = tokens.findIndex(
        (token) => token.kind === 'operator' && token.operatorKind === 'arithmeticEnd',
      );
      const truncated = [...tokens.slice(0, closing), tokens[tokens.length - 1]];
      const source = { tokens: truncated, tokenText };

      expect(closingTokenIndex({ source, index: 0, kind: 'arithmetic' })).toBeNull();
    });
  });
});
