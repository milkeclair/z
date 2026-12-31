import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { analyzeCalls } from '../../src/diagnostics/calls';
import { callDiagnostics } from '../support/callDiagnostics';
import { callsAfterDefinition } from '../support/callsAfterDefinition';
import { createDiagnosticFixture } from '../support/diagnosticFixture';
import { hydrateFixture } from '../support/hydrateFixture';
import { isolatedResolutionContext } from '../support/isolatedResolutionContext';

const fixture = createDiagnosticFixture();

beforeAll(async () => {
  const environment = await fixture.initialize();

  expect(environment.kind).toBe('available');
});

afterAll(() => fixture.closeShell());

afterEach(() => {
  vi.restoreAllMocks();
  fixture.cleanupProjects();
});

describe('validateTextDocument', () => {
  describe('一般の関数呼び出しや置換内の呼び出しを診断する場合', () => {
    test('一般名の関数・正確なコマンドrangeと位置番号で不足を判定する', () => {
      const project = fixture.prepare('  "greet" one\n');

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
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

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('関数名と同名の非コマンド構文を診断する場合', () => {
    test('通常の引数にある関数名を呼び出しにしない', () => {
      const source = 'print greet\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('文字列中の関数名を呼び出しにしない', () => {
      const source = 'print "greet"\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('コメント中の関数名を呼び出しにしない', () => {
      const source = '# greet\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('リダイレクト先の関数名を呼び出しにしない', () => {
      const source = 'print > greet\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('引用や行継続を含む位置引数を数える場合', () => {
    test('複数行の引用を一つの引数として数える', () => {
      const source = 'greet "one\ntwo" three\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('行継続でつながる引数を同じ呼び出しで数える', () => {
      const source = `greet one \\\n two\n`;

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('引用したscalar展開は一つの引数として扱う', () => {
      const project = fixture.prepare('greet "$value"\n');

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
        { message: 'Missing required argument(s): $2' },
      ]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('実行区切りやリダイレクトを引数から除外する場合', () => {
    test('パイプの後のコマンドを引数に数えない', () => {
      const source = 'greet one | print two\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });

    test('リダイレクト先を引数に数えない', () => {
      const source = 'greet one > two\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });

    test('セミコロンの後のコマンドを引数に数えない', () => {
      const source = 'greet one; print two\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });

    test('論理積の後のコマンドを引数に数えない', () => {
      const source = 'greet one && print two\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('展開によって引数の個数が不確定になる場合', () => {
    test('引用されていない変数の展開数を保留する', () => {
      const source = 'greet $values\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('全位置引数の展開数を保留する', () => {
      const source = 'greet "$@"\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('globの展開数を保留する', () => {
      const source = 'greet *\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('グローバルaliasの展開数を保留する', () => {
      const source = 'greet FIXTURE_GLOBAL\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('配列の展開数を保留する', () => {
      const source = 'greet "$' + '{array[@]}"\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('静的なkeyや名前のエスケープを照合する場合', () => {
    test('名前付き引数を静的なkeyから照合する', () => {
      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare('greet option=""\n', { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
      const project2 = fixture.prepare('greet option=\n', { definitions: doc });

      const diagnostics2 = validateTextDocument(project2);

      expect(callDiagnostics(diagnostics2)).toEqual([]);
      const project3 = fixture.prepare('greet "option=value"\n', { definitions: doc });

      const diagnostics3 = validateTextDocument(project3);

      expect(callDiagnostics(diagnostics3)).toEqual([]);
    });

    test('名前のエスケープを除いて照合する', () => {
      const argument = 'op\\tion=value';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('二重引用された名前付き引数を解決する場合', () => {
    test('二重引用された名前付き引数を数える', () => {
      const argument = '"option=value with spaces"';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('二重引用された空の名前付き引数を数える', () => {
      const argument = '"option="';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('二重引用された動的な値も同じ名前へ対応付ける', () => {
      const argument = '"option=$value"';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('単引用や部分的な引用を含む名前付き引数の場合', () => {
    test('単引用された名前付き引数を数える', () => {
      const argument = "'option=value with spaces'";

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('名前の途中に引用があっても照合する', () => {
      const argument = 'op"tion"=value';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('名前と値が別々に引用されても照合する', () => {
      const argument = '"option"="$value"';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('値だけが引用された名前付き引数を数える', () => {
      const argument = 'option="value"';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('名前付き引数の形式に当てはまらない場合', () => {
    test('別名の名前付き引数では不足を解消しない', () => {
      const argument = '"other=value"';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
        { code: 'missing-named-argument', message: 'Missing required named argument: option' },
      ]);
    });

    test('数字から始まる名前を名前付き引数にしない', () => {
      const argument = '"9option=value"';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
        { code: 'missing-named-argument', message: 'Missing required named argument: option' },
      ]);
    });

    test('ハイフンを含む別名では不足を解消しない', () => {
      const argument = '"option-extra=value"';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
        { code: 'missing-named-argument', message: 'Missing required named argument: option' },
      ]);
    });

    test('等号のない単語では不足を解消しない', () => {
      const argument = '"option"';

      const doc = '# $option: value\ngreet() { print "$option" }\n';

      const project = fixture.prepare(`greet ${argument}\n`, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
        { code: 'missing-named-argument', message: 'Missing required named argument: option' },
      ]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('位置引数と名前付き引数を区別する場合', () => {
    test('引用した名前付き引数を位置引数へ数えない', () => {
      const doc = '# $1: first\n# $option: value\ngreet() { print "$1" "$option" }\n';

      const project = fixture.prepare('greet "option=value"\n', { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([
        { code: 'missing-positional-argument', message: 'Missing required argument(s): $1' },
      ]);
      const project2 = fixture.prepare('greet "option=$value" first\n', { definitions: doc });

      const diagnostics2 = validateTextDocument(project2);

      expect(callDiagnostics(diagnostics2)).toEqual([]);
    });

    test('失敗ログの実例を名前付き引数として認識する', () => {
      const doc = '# $message: error message\nz.t.log.failure._handle() { print "$message" }\n';
      const source =
        'z.t.log.failure._handle "message=failed: expected [ $expect_display ] but got [ $actual_display ]"\n';

      const project = fixture.prepare(source, { definitions: doc });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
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
