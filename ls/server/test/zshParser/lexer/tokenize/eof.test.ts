import { describe, expect, test } from 'vitest';
import { reconstructedSource } from '../../../support/reconstructedSource';
import { tokenize } from './helper';

describe('Lexer.tokenize', () => {
  describe('入力末尾を読み取る場合', () => {
    test('空文字列はEOFトークンのみを返す', () => {
      const sourceFile = 'empty.zsh';

      expect(tokenize('', { sourceFile })).toEqual({
        tokens: [
          {
            kind: 'eof',
            value: '',
            sourceFile,
            range: {
              start: { offset: 0, line: 0, character: 0 },
              end: { offset: 0, line: 0, character: 0 },
            },
          },
        ],
        diagnostics: [],
      });
    });
  });

  describe('未終端のヒアドキュメントがある場合', () => {
    test('深い未完成の終端語でもヒアドキュメント検出を再帰させない', () => {
      const delimiterDepth = 2000;
      const delimiter = `${'$(cat <<'.repeat(delimiterDepth)}EOF${')'.repeat(delimiterDepth)}`;
      const source = `cat <<${delimiter}\n`;
      const lexed = tokenize(source);

      expect(reconstructedSource(lexed.tokens)).toBe(source);
      expect(lexed.diagnostics).toMatchObject([{ kind: 'unclosedHereDocument' }]);
    });
  });
});
