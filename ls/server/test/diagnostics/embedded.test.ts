import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import type { ShellEnvironment } from '../../src/diagnostics/shellEnvironment';
import { analyzeEmbeddedCode } from '../../src/embeddedCode';
import { Lexer } from '../../src/zshParser/lexer';
import { analyzeFixture } from '../support/analyzeFixture';
import { callDiagnostics } from '../support/callDiagnostics';
import { createDiagnosticFixture } from '../support/diagnosticFixture';

const fixture = createDiagnosticFixture();

afterEach(() => {
  vi.restoreAllMocks();
  fixture.cleanupProjects();
});

const environment: ShellEnvironment = {
  kind: 'available',
  symbols: {
    commands: new Set(['cat']),
    builtins: new Set(['print', ':', 'true', 'eval', 'alias', 'zmodload']),
    aliases: new Set(),
    globalAliases: new Set(),
    suffixAliases: new Set(),
    functions: new Set(),
  },
  commandBuiltins: false,
};

const definitions = [
  '# $code [code]: commands',
  'run_code() { print "$code" }',
  '# $1: value',
  'needs() { print "$1" }',
  '',
].join('\n');

function createDiagnosticProject(content: string, documentation = definitions) {
  return fixture.prepare(content, { definitions: documentation, environment });
}

/** 定義だけを書き換え、同じ呼び出し文書を以前の解析結果から再診断する。 */
function refreshDefinition(
  project: ReturnType<typeof createDiagnosticProject>,
  documentation: string,
) {
  fs.writeFileSync(fileURLToPath(project.definitionUri), documentation);

  return analyzeFixture({
    projectRoot: project.root,
    documents: [project.textDocument],
    environment,
    previous: project,
  }).diagnostics;
}

function reportFor(files: ReturnType<typeof refreshDiagnosticSnapshot>['files'], uri: string) {
  const report = files.get(uri);

  if (!report) {
    throw new Error('caller report expected');
  }

  return report;
}

/** 予算の試験では実際に構築した呼び出し情報を解析の入力にする。 */
function embeddedAnalysisInput(project: ReturnType<typeof createDiagnosticProject>) {
  const report = reportFor(project.diagnostics.files, project.textDocument.uri);

  return {
    project: { files: project.snapshot.hydrator.files, targets: project.snapshot.targets },
    source: {
      file: report.source.file,
      calls: report.source.facts.calls,
      context: project.diagnostics.context,
    },
  };
}

// コードを解析して、呼び出しに関する診断だけを入力ごとに検証する。
function expectCallDiagnostics(
  project: ReturnType<typeof createDiagnosticProject>,
  expected: readonly Partial<ReturnType<typeof validateTextDocument>[number]>[],
): void {
  const diagnostics = validateTextDocument(project);

  expect(callDiagnostics(diagnostics)).toMatchObject(expected);
}

// 認識した埋め込みコードの未定義コマンドは、元の文字列上の正確な範囲で報告する。
function expectMissingCommand(source: string, documentation = definitions): void {
  const command = 'missing-command';
  const project = createDiagnosticProject(source, documentation);
  const start = source.indexOf(command);

  const diagnostics = validateTextDocument(project);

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

      const diagnostics = validateTextDocument(project);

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
        validateTextDocument(createDiagnosticProject("command run_code code='missing-command'\n")),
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

      const diagnostics = validateTextDocument(project);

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

describe('analyzeEmbeddedCode', () => {
  describe('埋め込みコードの位置を原文へ対応付ける場合', () => {
    test('ANSI escapeのコマンド位置を元のescape範囲へ戻す', () => {
      const rawCommand = String.raw`\x6dissing-command`;
      const source = `${String.raw`run_code code=$'print ok\n${rawCommand}'`}\n`;
      const item = callDiagnostics(validateTextDocument(createDiagnosticProject(source)))[0];

      expect(item?.code).toBe('undefined-command');
      expect(item?.range).toEqual({
        start: { line: 0, character: source.indexOf(rawCommand) },
        end: { line: 0, character: source.indexOf(rawCommand) + rawCommand.length },
      });
    });

    test('CRLFと日本語を含む物理行の位置を保持する', () => {
      const source = "run_code code='print 日本\r\n  missing-command'\r\n";

      const project = createDiagnosticProject(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
        {
          range: { start: { line: 1, character: 2 }, end: { line: 1, character: 17 } },
        },
      ]);
    });

    test('絵文字より後の位置をUTF-16として返す', () => {
      const source = "print 😀; run_code code='missing-command'\n";

      const project = createDiagnosticProject(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)[0]?.range.start.character).toBe(
        source.indexOf('missing-command'),
      );
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('入れ子のコードと構文診断を原文へ対応付ける場合', () => {
    test('入れ子のコード文字列も元のfileへ診断を返す', () => {
      const source = 'run_code code="run_code code=\'missing-command\'"\n';

      const project = createDiagnosticProject(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
        {
          code: 'undefined-command',
          range: { start: { line: 0, character: source.indexOf('missing-command') } },
        },
      ]);
    });

    test('内側の構文エラーを元の文字列内へ返す', () => {
      const source = "run_code code='if true; then print ok'\n";
      const closingQuote = source.lastIndexOf("'");
      const diagnostics = validateTextDocument(createDiagnosticProject(source));

      expect(diagnostics).toEqual([
        {
          code: 'missingCompoundEnd',
          message: 'Expected fi',
          severity: 1,
          source: 'z-ls/parser',
          range: {
            start: { line: 0, character: closingQuote },
            end: { line: 0, character: closingQuote },
          },
        },
      ]);
    });

    test('コード内のドキュメント診断も元の位置へ返す', () => {
      const source = "run_code code='# $1 [unknown]: value\ninner() { : }'\n";

      const project = createDiagnosticProject(source);

      const diagnostics = validateTextDocument(project);

      expect(diagnostics).toMatchObject([
        { code: 'invalidParameterDoc', source: 'z-ls/documentation' },
      ]);
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('外側と内側のスコープを分離する場合', () => {
    test('内側の関数・alias・zmodload宣言をそのコード内だけで解決する', () => {
      const source =
        "run_code code='inner() { : }; alias local_alias=print; zmodload zsh/zselect; inner; local_alias; zselect'\ninner\n";

      const project = createDiagnosticProject(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
        { code: 'undefined-command', range: { start: { line: 1, character: 0 } } },
      ]);
    });

    test('外部文書のreceiverと内側の関数スコープを解決する', () => {
      const project = createDiagnosticProject('');
      const text = `${definitions}run_code code='missing-command'\n`;
      const document = TextDocument.create(
        pathToFileURL(path.join(path.dirname(project.root), 'outside-code.zsh')).href,
        'shellscript',
        1,
        text,
      );
      const { diagnostics: next } = analyzeFixture({
        projectRoot: project.root,
        documents: [project.textDocument, document],
        environment,
        previous: { snapshot: project.snapshot },
      });

      expect(callDiagnostics(reportFor(next.files, document.uri).items)).toMatchObject([
        { code: 'undefined-command' },
      ]);
    });

    test('内側の関数が引数契約を持つ場合も診断する', () => {
      const source = 'run_code code=\'# $1: value\ninner() { print "$1" }; inner\'\n';

      expectCallDiagnostics(createDiagnosticProject(source), [
        { code: 'missing-positional-argument' },
      ]);
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('診断の抑制と重複を制御する場合', () => {
    test('内側のignoreを仮想行へ適用し、外側へ漏らさない', () => {
      const source = `${String.raw`run_code code=$'missing-one # zls: ignore\nmissing-two'`}\nmissing-three\n`;
      const items = callDiagnostics(validateTextDocument(createDiagnosticProject(source)));

      expect(items).toMatchObject([
        {
          code: 'undefined-command',
          message: 'missing-two is not defined in the project or shell environment.',
          range: {
            start: { line: 0, character: source.indexOf('missing-two') },
            end: { line: 0, character: source.indexOf('missing-two') + 'missing-two'.length },
          },
        },
        {
          code: 'undefined-command',
          message: 'missing-three is not defined in the project or shell environment.',
          range: {
            start: { line: 1, character: 0 },
            end: { line: 1, character: 'missing-three'.length },
          },
        },
      ]);
    });

    test('外側の制御コメントで同じ物理行のコード診断を抑制する', () => {
      const project = createDiagnosticProject(
        "run_code code='missing-command' # zls: ignore undefined-command\n",
      );

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('外側のコマンド置換は重複診断しない', () => {
      const source = 'run_code code="$(missing-command)"\n';

      const project = createDiagnosticProject(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toHaveLength(1);
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('定義編集と未変更文書の再診断を行う場合', () => {
    test('引数の型アノテーションの変更で未編集の呼び出しを再評価する', () => {
      const project = createDiagnosticProject(
        "run_code code='missing-command'\n",
        '# $code: text\nrun_code() { print "$code" }\n',
      );

      expect(callDiagnostics(validateTextDocument(project))).toEqual([]);
      const next = refreshDefinition(project, definitions);

      expect(callDiagnostics(reportFor(next.files, project.textDocument.uri).items)).toHaveLength(
        1,
      );
    });

    test('許可値の編集で未編集のコードを再診断する', () => {
      const project = createDiagnosticProject(
        "run_code code='call_original'\n",
        '# $code [code | \'call_original\']: commands\nrun_code() { print "$code" }\n',
      );

      const diagnostics2 = validateTextDocument(project);

      expect(callDiagnostics(diagnostics2)).toEqual([]);
      const next = refreshDefinition(project, definitions);

      expect(callDiagnostics(reportFor(next.files, project.textDocument.uri).items)).toHaveLength(
        1,
      );
    });

    test('重複した許可値を変更しても正しく再評価する', () => {
      const project = createDiagnosticProject(
        "run_code code='new_value'\n",
        "# $code [code | 'old' | 'old']: commands\nrun_code() { print \"$code\" }\n",
      );

      const diagnostics2 = validateTextDocument(project);

      expect(callDiagnostics(diagnostics2)).toHaveLength(1);
      const next = refreshDefinition(
        project,
        "# $code [code | 'old' | 'new_value']: commands\nrun_code() { print \"$code\" }\n",
      );

      expect(callDiagnostics(reportFor(next.files, project.textDocument.uri).items)).toEqual([]);
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('解析結果を変更せず再利用する場合', () => {
    test('未編集のreportとfactsを再利用する', () => {
      const project = createDiagnosticProject("run_code code='missing-command'\n");

      expect(
        refreshDiagnosticSnapshot({
          snapshot: project.snapshot,
          environment,
          previous: project.diagnostics,
        }),
      ).toBe(project.diagnostics);
    });

    test('変更がなければコードを再parseしない', () => {
      const project = createDiagnosticProject("run_code code='missing-command'\n");
      const spy = vi.spyOn(Lexer, 'tokenize');

      expect(
        refreshDiagnosticSnapshot({
          snapshot: project.snapshot,
          environment,
          previous: project.diagnostics,
        }),
      ).toBe(project.diagnostics);
      expect(spy).not.toHaveBeenCalled();
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('解析予算を制限する場合', () => {
    test('入れ子の深さ上限で解析を止める', () => {
      const limits = { maxDepth: 0 };

      const project = createDiagnosticProject("run_code code='missing-command'\n");
      const spy = vi.spyOn(Lexer, 'tokenize');
      const items = analyzeEmbeddedCode({
        ...embeddedAnalysisInput(project),
        limits,
      }).diagnostics;

      expect(items).toMatchObject([{ code: 'embedded-analysis-limit' }]);
      expect(spy).not.toHaveBeenCalled();
    });

    test('解析文字数の上限で解析を止める', () => {
      const limits = { maxText: 4 };

      const project = createDiagnosticProject("run_code code='missing-command'\n");
      const spy = vi.spyOn(Lexer, 'tokenize');
      const items = analyzeEmbeddedCode({
        ...embeddedAnalysisInput(project),
        limits,
      }).diagnostics;

      expect(items).toMatchObject([{ code: 'embedded-analysis-limit' }]);
      expect(spy).not.toHaveBeenCalled();
    });

    test('一つの呼び出しの複数コード引数でも合計予算を守る', () => {
      const project = createDiagnosticProject(
        "run_code 'missing-one' 'missing-two'\n",
        '# $@ [code]: commands\nrun_code() { print "$@" }\n',
      );
      const items = analyzeEmbeddedCode({
        ...embeddedAnalysisInput(project),
        limits: { maxText: 20 },
      }).diagnostics;

      expect(items).toHaveLength(2);
      expect(items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'embedded-analysis-limit' }),
          expect.objectContaining({
            code: 'undefined-command',
            message: expect.stringMatching(/^missing-one /),
          }),
        ]),
      );
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('コード文字列の副作用を防ぐ場合', () => {
    test('コマンド文字列を実行しない', () => {
      const project = createDiagnosticProject('');
      const marker = path.join(project.root, 'never-created');
      const document = TextDocument.create(
        project.textDocument.uri,
        'shellscript',
        2,
        `run_code code='print changed > ${marker}'\n`,
      );
      analyzeFixture({
        projectRoot: project.root,
        documents: [document],
        environment,
        previous: project,
      });

      expect(fs.existsSync(marker)).toBe(false);
    });
  });
});
