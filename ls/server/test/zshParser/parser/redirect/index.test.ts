import { describe, expect, test } from 'vitest';
import { listItem } from '../../../support/listItem';
import { parseSource } from '../../../support/parseSource';

function expectMissingHeader(header: string): void {
  const parsed = parseSource(`cat <<${header}\nprint after\n`, 'test.zsh');

  expect(parsed.diagnostics).toContainEqual(expect.objectContaining({ kind: 'unexpectedToken' }));
  expect(parsed.ast.comments).toHaveLength(1);
  expect(parsed.ast.syntax.body.items).toHaveLength(2);

  const cat = listItem(parsed.ast.syntax.body.items[0]).simple;
  const after = listItem(parsed.ast.syntax.body.items[1]).simple;

  expect(cat.syntax).toMatchObject({
    commandName: { value: 'cat' },
    redirects: [{ operator: '<<', target: null, hereDocument: null }],
  });
  expect(after.syntax).toMatchObject({
    commandName: { value: 'print' },
    arguments: [{ raw: 'after' }],
    redirects: [],
  });
}

describe('Parser.parse', () => {
  describe('終端語の位置にコメントがある場合', () => {
    test('終端語の前に空白とコメントだけがある場合を診断する', () => {
      const header = ' # note';

      expectMissingHeader(header);
    });

    test('空白のないハッシュを終端語として保持する', () => {
      const header = '#EOF';

      expectMissingHeader(header);
    });

    test('行継続の後にコメントだけがある場合を診断する', () => {
      const header = '\\\n # note';

      expectMissingHeader(header);
    });
  });
});

describe('Parser.parse', () => {
  describe('終端語の行継続や入れ子を解析する場合', () => {
    test('終端語の継続行は本文を引用扱いにしない', () => {
      const source = 'cat <<EO\\\nF\n$value\nEOF\n';
      const parsed = parseSource(source, 'test.zsh');

      expect(parsed.lexerDiagnostics).toEqual([]);
      const cat = listItem(parsed.ast.syntax.body.items[0]).simple;
      expect(cat.syntax.redirects).toMatchObject([
        { hereDocument: { header: { delimiter: 'EOF', quoted: false } } },
      ]);
    });

    test('<<-は継続で連結した行の途中のタブを保持して終端を照合する', () => {
      const source = 'cat <<-EOF\nEO\\\n\tF\nEOF\nprint after\n';
      const parsed = parseSource(source, 'test.zsh');

      expect(parsed.lexerDiagnostics).toEqual([]);
      const cat = listItem(parsed.ast.syntax.body.items[0]).simple;
      expect(cat.syntax.redirects).toMatchObject([{ hereDocument: { raw: 'EO\\\n\tF\n' } }]);
      expect(parsed.ast.syntax.body.items).toHaveLength(2);
    });
  });
});
