import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../src/zshParser/lexer';
import { indexTokenText } from '../../../src/zshParser/source/tokenTextIndex';

/** 字句の内容は変えず、実際には隣接しない座標を持つ入力を作る。 */
function discontiguousTokens(source: string, gap: number) {
  const { tokens } = Lexer.tokenize(source);
  const physicalOrigin = 50;

  return tokens.map((token, ordinal) => {
    const displacement = physicalOrigin + ordinal * gap;
    const { start, end } = token.range;

    return {
      ...token,
      range: {
        start: {
          ...start,
          offset: start.offset + displacement,
          character: start.character + displacement,
        },
        end: {
          ...end,
          offset: end.offset + displacement,
          character: end.character + displacement,
        },
      },
    };
  });
}

describe('indexTokenText', () => {
  describe('字句を連結した文字列の位置を求める場合', () => {
    test('物理的な座標に間隔があっても文字列のUTF-16長で索引を作る', () => {
      const physicalGap = 4;
      const adjusted = discontiguousTokens('a 😀 b', physicalGap);
      const tokenText = indexTokenText(adjusted);
      const emojiIndex = 2;
      const emoji = adjusted[emojiIndex];

      expect(emoji.value).toBe('😀');
      expect(emoji.range.start.offset - adjusted[emojiIndex - 1].range.end.offset).toBe(
        physicalGap,
      );

      expect(tokenText.text).toBe('a 😀 b');
      expect(tokenText.ends).toEqual([
        'a'.length,
        'a '.length,
        'a 😀'.length,
        'a 😀 '.length,
        'a 😀 b'.length,
        'a 😀 b'.length,
      ]);
      const suffix = tokenText.sliceFrom(adjusted, emojiIndex);

      expect(suffix.text).toBe('😀 b');
      expect(suffix.indexAtLength('😀'.length)).toBe(emojiIndex);
      expect(suffix.indexAtLength(-1)).toBeNull();
    });

    test('字句がなければ空の文字列と索引を返す', () => {
      expect(indexTokenText([])).toMatchObject({ text: '', ends: [] });
    });

    test('空の文書では長さ0の終端字句を索引に残す', () => {
      const { tokens } = Lexer.tokenize('');

      expect(indexTokenText(tokens)).toMatchObject({ text: '', ends: [0] });
    });
  });
});

describe('indexTokenText.sliceFrom', () => {
  describe('回復のため一時的に字句列が短縮された場合', () => {
    test('元の索引を共有しても現在の終端より後ろの文字列を含めない', () => {
      const { tokens } = Lexer.tokenize('print a\nnext');
      const tokenText = indexTokenText(tokens);
      const next = 4;

      expect(tokens[next]).toMatchObject({ kind: 'word', value: 'next' });
      const current = [...tokens.slice(0, next), tokens[tokens.length - 1]];

      const suffix = tokenText.sliceFrom(current, 0);

      expect(suffix.text).toBe('print a\n');
      expect(suffix.indexAtLength('print a\n'.length)).toBe(next - 1);
      expect(suffix.indexAtLength(tokenText.text.length)).toBeNull();
      expect(tokenText.sliceFrom(tokens, 0).text).toBe('print a\nnext');
    });

    test('負の位置と字句列の直後からは長さ0でも字句を取得できない', () => {
      const { tokens } = Lexer.tokenize('a');
      const tokenText = indexTokenText(tokens);

      expect(tokenText.sliceFrom(tokens, -1).indexAtLength(0)).toBeNull();
      expect(tokenText.sliceFrom(tokens, tokens.length).indexAtLength(0)).toBeNull();
    });
  });
});
