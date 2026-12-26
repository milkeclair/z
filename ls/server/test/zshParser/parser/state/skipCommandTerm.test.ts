import { describe, expect, test } from 'vitest';
import { skipCommandTerm } from '../../../../src/zshParser/parser/state/skipCommandTerm';
import { parseStateFixture } from '../../../support/parseStateFixture';

describe('skipCommandTerm', () => {
  describe('コマンドの区切りから次の構文へ移動する場合', () => {
    test('コメントと改行とセミコロンを越えて次の単語を読む', () => {
      const source = ' # comment\n;\n print value';
      const initial = parseStateFixture(source);
      const next = skipCommandTerm(initial);

      expect(next.source.tokens[next.index]).toMatchObject({
        kind: 'word',
        value: 'print',
        range: { start: { offset: source.indexOf('print') } },
      });
      expect(next.source).toBe(initial.source);
      expect(next.nesting).toBe(initial.nesting);
      expect(next.observations).toBe(initial.observations);
    });

    test('バックグラウンド実行の演算子は消費しない', () => {
      const initial = parseStateFixture('& print value');

      expect(skipCommandTerm(initial)).toBe(initial);
    });
  });
});
