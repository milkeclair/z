import { describe, expect, test } from 'vitest';
import { commandFromItem, parse, simpleCommandFromItem } from './helper';

const PrintBody = {
  kind: 'list',
  items: [
    {
      sublist: {
        first: {
          first: {
            kind: 'simpleCommand',
            syntax: { commandName: { value: 'print' }, arguments: [{ raw: 'x' }] },
          },
        },
      },
    },
  ],
};

const InputWord = {
  raw: '<(print x)',
  parts: [{ kind: 'processSubstitution', raw: '<(print x)', direction: 'input', body: PrintBody }],
};

// 置換本体のリダイレクトにヒアドキュメントが属することを確認するための期待値。
function hereDocBody(content: string) {
  return {
    items: [
      {
        sublist: {
          first: {
            first: {
              kind: 'simpleCommand',
              syntax: {
                commandName: { value: 'cat' },
                redirects: [
                  { operator: '<<', target: { raw: 'EOF' }, hereDocument: { raw: content } },
                ],
              },
            },
          },
        },
      },
    ],
  };
}

const FileSubstitution = {
  kind: 'processSubstitution',
  raw: '=(cat <<EOF\n) literal\nEOF\n)',
  direction: 'file',
  body: hereDocBody(') literal\n'),
};

function expectFileSubstitution(gap: string): void {
  const source = `items=(${gap}=(cat <<EOF\n) literal\nEOF\n))\n`;
  const result = parse(source);

  expect(result.diagnostics).toEqual([]);
  expect(result.ast.syntax.body.items).toHaveLength(1);
  const assignments = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax
    .prefixAssignments;

  expect(assignments).toMatchObject([
    {
      target: { name: { value: 'items' } },
      value: {
        value: {
          parts: [
            { kind: 'stringLiteral', value: `(${gap}` },
            FileSubstitution,
            { kind: 'stringLiteral', value: ')' },
          ],
        },
      },
    },
  ]);
}

function expectHeaderSubstitution(source: string, expected: object): void {
  const result = parse(source);

  expect(result.diagnostics).toEqual([]);
  expect(result.ast.syntax.body.items).toHaveLength(1);
  expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject(expected);
}

function expectArgumentSubstitution(raw: string, direction: 'input' | 'output' | 'file'): void {
  const result = parse(`cat ${raw}`);

  expect(result.diagnostics).toEqual([]);
  expect(result.ast.syntax.body.items).toHaveLength(1);
  const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

  expect(argument).toMatchObject({
    raw,
    parts: [{ kind: 'processSubstitution', raw, direction, body: PrintBody }],
  });
}

describe('Parser.parse', () => {
  describe('配列内で置換を解析する場合', () => {
    test('空白の後のファイル置換を配列要素として保持する', () => {
      expectFileSubstitution(' ');
    });

    test('タブの後のファイル置換を配列要素として保持する', () => {
      expectFileSubstitution('\t');
    });

    test('改行の後のファイル置換を配列要素として保持する', () => {
      expectFileSubstitution('\n');
    });

    test('配列中の置換にも独立したcommandの字句状態を持つ', () => {
      const source = 'items=(<(cat <<EOF\n) literal # $fake\nEOF\n))\n# after\n';
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.comments).toMatchObject([{ text: '# after' }]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      const assignments = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax
        .prefixAssignments;

      expect(assignments).toMatchObject([
        {
          target: { name: { value: 'items' } },
          value: {
            value: {
              parts: [
                { kind: 'stringLiteral', value: '(' },
                {
                  kind: 'processSubstitution',
                  raw: '<(cat <<EOF\n) literal # $fake\nEOF\n)',
                  direction: 'input',
                  body: hereDocBody(') literal # $fake\n'),
                },
                { kind: 'stringLiteral', value: ')' },
              ],
            },
          },
        },
      ]);
    });
  });

  describe('複合コマンドのヘッダで置換を読む場合', () => {
    test('forの列挙値をプロセス置換として読む', () => {
      expectHeaderSubstitution('for item in <(print x); do :; done', {
        kind: 'forCommand',
        header: { form: 'variables', words: [InputWord] },
      });
    });

    test('selectの列挙値をプロセス置換として読む', () => {
      expectHeaderSubstitution('select item in <(print x); do :; done', {
        kind: 'selectCommand',
        header: { form: 'variables', words: [InputWord] },
      });
    });

    test('foreachの列挙値をプロセス置換として読む', () => {
      expectHeaderSubstitution('foreach item (<(print x))\n:\nend', {
        kind: 'foreachCommand',
        header: { form: 'variables', words: [InputWord] },
      });
    });

    test('caseの比較対象をプロセス置換として読む', () => {
      expectHeaderSubstitution('case <(print x) in *) :;; esac', {
        kind: 'caseCommand',
        subject: InputWord,
      });
    });

    test('repeatの回数をプロセス置換として読む', () => {
      expectHeaderSubstitution('repeat <(print x) do :; done', {
        kind: 'repeatCommand',
        count: InputWord,
      });
    });
  });

  describe('置換の種類と本体を解析する場合', () => {
    test('入力プロセス置換の本体を保持する', () => {
      expectArgumentSubstitution('<(print x)', 'input');
    });

    test('出力プロセス置換の本体を保持する', () => {
      expectArgumentSubstitution('>(print x)', 'output');
    });

    test('ファイル置換の本体を保持する', () => {
      expectArgumentSubstitution('=(print x)', 'file');
    });
  });
});
