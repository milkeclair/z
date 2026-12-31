import { describe, expect, test } from 'vitest';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { analyzeCalls } from '../../src/diagnostics/calls';
import { callDiagnostics } from '../support/callDiagnostics';
import { callsAfterDefinition } from '../support/callsAfterDefinition';
import { createDiagnosticFixture } from '../support/diagnosticFixture';
import { hydrateFixture } from '../support/hydrateFixture';
import { isolatedResolutionContext } from '../support/isolatedResolutionContext';

const fixture = createDiagnosticFixture();

describe('validateTextDocument', () => {
  describe('一般の関数呼び出しや置換内の呼び出しを診断する場合', () => {
    test('一般名の関数・正確なコマンドrangeと位置番号で不足を判定する', () => {
      expect(fixture.calls('  "greet" one\n')).toMatchObject([
        {
          code: 'missing-positional-argument',
          message: 'Missing required argument(s): $2',
          range: { start: { line: 0, character: 2 }, end: { line: 0, character: 9 } },
        },
      ]);
      const project2 = fixture.prepare('greet one two\n', {
        definitions: '# $3: third\ngreet() { print "$3" }\n',
      });

      const diagnostics2 = validateTextDocument(project2);

      expect(callDiagnostics(diagnostics2)).toMatchObject([
        { message: 'Missing required argument(s): $3' },
      ]);
    });

    test('コマンド置換の中の呼び出しを診断する', () => {
      const source = 'print "$(greet one two)"\n';

      expect(fixture.calls(source)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('関数名と同名の非コマンド構文を診断する場合', () => {
    test('通常の引数にある関数名を呼び出しにしない', () => {
      const source = 'print greet\n';

      expect(fixture.calls(source)).toEqual([]);
    });

    test('文字列中の関数名を呼び出しにしない', () => {
      const source = 'print "greet"\n';

      expect(fixture.calls(source)).toEqual([]);
    });

    test('コメント中の関数名を呼び出しにしない', () => {
      const source = '# greet\n';

      expect(fixture.calls(source)).toEqual([]);
    });

    test('リダイレクト先の関数名を呼び出しにしない', () => {
      const source = 'print > greet\n';

      expect(fixture.calls(source)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('引用や行継続を含む位置引数を数える場合', () => {
    test('複数行の引用を一つの引数として数える', () => {
      const source = 'greet "one\ntwo" three\n';

      expect(fixture.calls(source)).toEqual([]);
    });

    test('行継続でつながる引数を同じ呼び出しで数える', () => {
      const source = `greet one \\\n two\n`;

      expect(fixture.calls(source)).toEqual([]);
    });

    test('引用したscalar展開は一つの引数として扱う', () => {
      expect(fixture.calls('greet "$value"\n')).toMatchObject([
        { message: 'Missing required argument(s): $2' },
      ]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('実行区切りやリダイレクトを引数から除外する場合', () => {
    test('パイプの後のコマンドを引数に数えない', () => {
      const source = 'greet one | print two\n';

      expect(fixture.calls(source)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });

    test('リダイレクト先を引数に数えない', () => {
      const source = 'greet one > two\n';

      expect(fixture.calls(source)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });

    test('セミコロンの後のコマンドを引数に数えない', () => {
      const source = 'greet one; print two\n';

      expect(fixture.calls(source)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });

    test('論理積の後のコマンドを引数に数えない', () => {
      const source = 'greet one && print two\n';

      expect(fixture.calls(source)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('展開によって引数の個数が不確定になる場合', () => {
    test('引用されていない変数の展開数を保留する', () => {
      const source = 'greet $values\n';

      expect(fixture.calls(source)).toEqual([]);
    });

    test('全位置引数の展開数を保留する', () => {
      const source = 'greet "$@"\n';

      expect(fixture.calls(source)).toEqual([]);
    });

    test('globの展開数を保留する', () => {
      const source = 'greet *\n';

      expect(fixture.calls(source)).toEqual([]);
    });

    test('グローバルaliasの展開数を保留する', () => {
      const source = 'greet FIXTURE_GLOBAL\n';

      expect(fixture.calls(source)).toEqual([]);
    });

    test('配列の展開数を保留する', () => {
      const source = 'greet "$' + '{array[@]}"\n';

      expect(fixture.calls(source)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('多数の呼び出しを解析する場合', () => {
    test('1000件の診断と参照先を出現順に保持する', () => {
      const count = 1000;
      const name = 'helper';
      const definition = `# $1: value\n${name}() { : }\n`;
      const firstCallLine = definition.split('\n').length - 1;

      const file = hydrateFixture({
        file: 'sample.zsh',
        content: `${definition}${`${name}\n`.repeat(count)}`,
      });
      const commands = callsAfterDefinition(file.analysis.ast.syntax.body.items, name);
      const result = analyzeCalls({
        project: { files: new Map(), targets: new Map() },
        source: {
          file,
          calls: commands,
          context: isolatedResolutionContext(),
        },
      });

      expect(result.targets.size).toBe(count);
      expect(commands).toHaveLength(count);
      expect([...result.targets.keys()]).toEqual(commands);

      for (const target of result.targets.values()) {
        expect(target).toBe(file.indexes.definitions[0]);
      }

      expect(result.diagnostics).toHaveLength(count);

      for (const [ordinal, diagnostic] of result.diagnostics.entries()) {
        const line = firstCallLine + ordinal;
        expect(diagnostic).toMatchObject({
          code: 'missing-positional-argument',
          range: { start: { line, character: 0 }, end: { line, character: name.length } },
        });
      }
    });
  });
});
