import { describe, expect, test } from 'vitest';
import { hereDocEnd } from '../../../src/zshGrammar/hereDocument';
import { heredocRedirect } from '../../zshParser/parser/heredocRedirect';

describe('hereDocEnd', () => {
  describe('論理的な終端行を読む場合', () => {
    test('引用しない場合は継続改行を越えて物理範囲を返す', () => {
      const text = 'body\r\nEO\\\r\nF\r\nrest';

      expect(
        hereDocEnd({
          text,
          start: 0,
          rules: { delimiter: 'EOF', quoted: false, stripTabs: false },
        }),
      ).toEqual({ start: text.indexOf('EO'), end: text.indexOf('rest') });
    });

    test('引用している場合は継続改行を終端の一部として解釈しない', () => {
      const text = 'EO\\\nF\nEOF\nrest';

      expect(
        hereDocEnd({ text, start: 0, rules: { delimiter: 'EOF', quoted: true, stripTabs: false } }),
      ).toEqual({ start: text.indexOf('EOF'), end: text.indexOf('rest') });
    });

    test('途中で不一致になった長い本文ではなくタブ付きの終端行を返す', () => {
      const unmatchedTailLength = 1000;
      const text = `EOx${'a'.repeat(unmatchedTailLength)}\n\tEOF\nrest`;

      expect(
        hereDocEnd({ text, start: 0, rules: { delimiter: 'EOF', quoted: false, stripTabs: true } }),
      ).toEqual({ start: text.indexOf('\tEOF'), end: text.indexOf('rest') });
    });
  });
});

/** 同じヒアドキュメントを通常のコマンドとコマンド置換の両方で検証する。 */
function expectHeredocContexts({
  header,
  input,
  raw,
}: {
  readonly header: string;
  readonly input: string;
  readonly raw: string;
}): void {
  for (const nested of [false, true]) {
    const redirect = heredocRedirect(`cat <<${header}\n${input}`, nested);

    expect(redirect.hereDocument?.raw).toBe(raw);
  }
}

describe('Parser.parse', () => {
  describe('本文と継続行を処理する場合', () => {
    test('継続で連結された終端語を認識する', () => {
      const header = 'EOF';
      const input = 'EO\\\nF\n';
      const raw = '';

      expectHeredocContexts({ header, input, raw });
    });

    test('本文と継続で連結された終端語を閉じとして扱わない', () => {
      const header = 'EOF';
      const input = 'x\\\nEOF\n) # literal\nEOF\n';
      const raw = 'x\\\nEOF\n) # literal\n';

      expectHeredocContexts({ header, input, raw });
    });

    test('引用した終端語の本文では行継続を解除しない', () => {
      const header = "'EOF'";
      const input = 'x\\\nEOF\n';
      const raw = 'x\\\n';

      expectHeredocContexts({ header, input, raw });
    });

    test('エスケープされたバックスラッシュを本文へ残す', () => {
      const header = 'EOF';
      const input = '\\\\\nEOF\n';
      const raw = '\\\\\n';

      expectHeredocContexts({ header, input, raw });
    });
  });
});
