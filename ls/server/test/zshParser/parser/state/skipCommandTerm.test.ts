import { describe, expect, test } from 'vitest';
import { currentToken } from '../../../../src/zshParser/parser/state/cursor';
import { skipCommandTerm } from '../../../../src/zshParser/parser/state/skipCommandTerm';
import { parseStateFixture } from '../../../support/parseStateFixture';

describe('skipCommandTerm', () => {
  describe('コマンドの区切りから次の構文へ移動する場合', () => {
    test('コメントと改行とセミコロンを越えて次の単語を読む', () => {
      const initial = parseStateFixture(' # comment\n;\n print value');
      const next = skipCommandTerm(initial);

      expect(currentToken(next)).toMatchObject({ kind: 'word', value: 'print' });
      expect(next.source).toBe(initial.source);
      expect(next.observations).toBe(initial.observations);
    });

    test('バックグラウンド実行の演算子は消費しない', () => {
      const initial = parseStateFixture('& print value');

      expect(skipCommandTerm(initial)).toBe(initial);
    });
  });
});
