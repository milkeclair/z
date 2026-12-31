import { describe, expect, test } from 'vitest';
import { callDiagnostics } from '../support/callDiagnostics';
import { embeddedFixture } from '../support/embeddedFixture';

const { createDiagnosticProject, expectCallDiagnostics, report } = embeddedFixture();

// 認識した埋め込みコードの未定義コマンドは、元の文字列上の正確な範囲で報告する。
function expectMissingCommand(source: string, documentation?: string): void {
  const command = 'missing-command';
  const project = createDiagnosticProject(source, documentation);
  const start = source.indexOf(command);

  const { items: diagnostics } = report(project);

  expect(callDiagnostics(diagnostics)).toMatchObject([
    {
      code: 'undefined-command',
      message: 'missing-command is not defined in the project or shell environment.',
      range: {
        start: { line: 0, character: start },
        end: { line: 0, character: start + command.length },
      },
    },
  ]);
}

describe('analyzeEmbeddedCode', () => {
  describe('呼び出し先の引数を解決する場合', () => {
    test('一般名の関数のコード引数を診断し、元の文字列へrangeを返す', () => {
      expectMissingCommand("run_code code='missing-command'\n");
    });

    test('文字列内の既知関数の引数不足を診断する', () => {
      expectCallDiagnostics(createDiagnosticProject("run_code code='needs'\n"), [
        { code: 'missing-positional-argument' },
      ]);
    });

    test('必須引数を満たすコード引数は診断しない', () => {
      expectCallDiagnostics(createDiagnosticProject("run_code code='needs value'\n"), []);
    });

    test('通常の文字列はコードとして診断しない', () => {
      expectCallDiagnostics(createDiagnosticProject("print 'missing-command'\n"), []);
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('型と許可値を照合する場合', () => {
    test('型アノテーションのない引数はコードとして診断しない', () => {
      const project = createDiagnosticProject(
        "run_code code='missing-command'\n",
        '# $code: text\nrun_code() { print "$code" }\n',
      );

      const diagnostics = report(project).items;

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('許可された特殊値はコードへ変換しない', () => {
      const definition =
        '# $code [code | \'call_original\']: commands\nrun_code() { print "$code" }\n';

      expectCallDiagnostics(
        createDiagnosticProject('run_code code=call_original\n', definition),
        [],
      );
    });

    test('許可値以外の文字列をコードとして診断する', () => {
      const definition =
        '# $code [code | \'call_original\']: commands\nrun_code() { print "$code" }\n';

      expectMissingCommand("run_code code='missing-command'\n", definition);
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('実行時の展開を含む場合', () => {
    test('変数だけからなるコード引数は保留する', () => {
      expectCallDiagnostics(createDiagnosticProject('run_code code="$commands"\n'), []);
    });

    test('固定文字列に外側の変数が含まれるコード引数も保留する', () => {
      expectCallDiagnostics(
        createDiagnosticProject('run_code code="missing-command $value"\n'),
        [],
      );
    });

    test('command modifierでは関数のコード引数として扱わない', () => {
      const items = callDiagnostics(
        report(createDiagnosticProject("command run_code code='missing-command'\n")).items,
      );

      expect(items).toHaveLength(1);
      expect(items[0].message.startsWith('run_code ')).toBe(true);
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('引数の表記とパラメータの対応を解決する場合', () => {
    test('単引用された名前付きコード引数を診断する', () => {
      expectMissingCommand("run_code 'code=missing-command'\n");
    });

    test('二重引用された名前付きコード引数を診断する', () => {
      expectMissingCommand('run_code "code=missing-command"\n');
    });

    test('名前の途中に引用があるコード引数を診断する', () => {
      expectMissingCommand("run_code co'de'='missing-command'\n");
    });

    test('位置引数のコード型を扱う', () => {
      const positional = '# $1 [code]: commands\nrun_code() { print "$1" }\n';

      expectMissingCommand("run_code 'missing-command'\n", positional);
    });

    test('rest引数の各コードを診断する', () => {
      const rest = '# $@ [code]: commands\nrun_code() { print "$@" }\n';

      const project = createDiagnosticProject("run_code 'missing-one' 'missing-two'\n", rest);

      const diagnostics = report(project).items;

      expect(callDiagnostics(diagnostics)).toMatchObject([
        { code: 'undefined-command', message: expect.stringMatching(/^missing-one /) },
        { code: 'undefined-command', message: expect.stringMatching(/^missing-two /) },
      ]);
    });

    test('展開で位置が不明でも名前付きコードは見つける', () => {
      expectMissingCommand("run_code $@ code='missing-command'\n");
    });

    test('展開で位置が不明な位置引数の診断を保留する', () => {
      const positional = '# $2 [code]: commands\nrun_code() { print "$2" }\n';

      expectCallDiagnostics(
        createDiagnosticProject("run_code $@ 'missing-command'\n", positional),
        [],
      );
    });
  });
});
