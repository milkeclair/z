import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../src/zshParser/lexer';
import { findDelimitedTokenEnd } from '../../../src/zshParser/source/delimitedTokenEnd';
import { createTokenTextIndex } from '../../../src/zshParser/source/tokenTextIndex';
import { isOperator } from '../../../src/zshParser/token';

describe('findDelimitedTokenEnd', () => {
  describe('対応する区切りを字句列から得る場合', () => {
    test('条件内の引用された終端記号を読み飛ばす', () => {
      const { tokens } = Lexer.tokenize('[[ x = "]]" ]] next');
      const source = { tokens, tokenText: createTokenTextIndex(tokens) };
      const end = findDelimitedTokenEnd({ source, index: 0, kind: 'condition' });

      expect(end).not.toBeNull();

      if (end === null) {
        throw new Error('condition end required');
      }

      expect(isOperator(tokens[end], 'conditionEnd')).toBe(true);
      expect(tokens[end].range.start.offset).toBe('[[ x = "]]" '.length);
    });

    test('回復用の末尾より後ろにある元の閉じ括弧を使用しない', () => {
      const { tokens } = Lexer.tokenize('(( i + 1 )) next');
      const tokenText = createTokenTextIndex(tokens);
      const closing = tokens.findIndex((token) => isOperator(token, 'arithmeticEnd'));
      const truncated = [...tokens.slice(0, closing), tokens[tokens.length - 1]];
      const source = { tokens: truncated, tokenText };

      expect(findDelimitedTokenEnd({ source, index: 0, kind: 'arithmetic' })).toBeNull();
    });
  });
});
