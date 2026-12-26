import { describe, expect, test } from 'vitest';
import { createCursor } from '../../../../src/zshParser/lexer/cursor';
import { createLexicalContext } from '../../../../src/zshParser/lexer/tokenize/context/scope';
import { readTokenizeStep } from '../../../../src/zshParser/lexer/tokenize/step';

describe('readTokenizeStep', () => {
  describe('字句スコープが変化する場合', () => {
    test('読み取った結果と次の字句位置を分けて返す', () => {
      const sourceFile = 'example.zsh';
      const initial = { cursor: createCursor('((x))'), context: createLexicalContext() };
      const opening = readTokenizeStep({ location: initial, sourceFile });
      const word = readTokenizeStep({ location: opening.next, sourceFile });
      const closing = readTokenizeStep({ location: word.next, sourceFile });

      expect(opening.tokens).toMatchObject([{ kind: 'operator', operatorKind: 'arithmeticStart' }]);
      expect(word.tokens).toMatchObject([{ kind: 'word', value: 'x' }]);
      expect(closing.tokens).toMatchObject([{ kind: 'operator', operatorKind: 'arithmeticEnd' }]);
      expect(opening.next.context.kind).toBe('arithmetic');
      expect(closing.next.context.kind).toBe('command');
      expect(closing.next.cursor.position.offset).toBe('((x))'.length);
      expect(initial.context.kind).toBe('command');
      expect(initial.cursor.position.offset).toBe(0);
    });
  });
});
