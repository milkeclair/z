import { describe, expect, test, vi } from 'vitest';
import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { argumentDiagnostics } from '../../src/diagnostics/argumentDiagnostics';
import { documentedParameters } from '../../src/functionResolution/documentedParameters';
import { createDiagnosticFixture } from '../support/diagnosticFixture';
import { hydrateFixture } from '../support/hydrateFixture';
import { isolatedResolutionContext } from '../support/isolatedResolutionContext';

describe('argumentDiagnostics', () => {
  describe('名前付き引数を照合する場合', () => {
    test('同じ名前を複数回指定しても位置引数として数えない', () => {
      const file = hydrateFixture({
        file: 'sample.zsh',
        content: '# $1: first\n# $option: value\nhelper() { : }\nhelper option=one option=two\n',
      });
      const call = file.analysis.ast.syntax.body.items.at(-1)?.sublist;
      const command = call?.kind === 'sublist' ? call.first.first : null;

      if (command?.kind !== 'simpleCommand' || command.syntax.commandName?.value !== 'helper') {
        throw new Error('helper call required');
      }

      const range = command.syntax.commandName.range;
      const mapRange = vi.fn<(value: typeof range) => typeof range>().mockReturnValue(range);
      const diagnostics = argumentDiagnostics({
        call: { words: command.syntax.arguments, range },
        parameters: documentedParameters(file.indexes.definitions[0]),
        context: isolatedResolutionContext(),
        mapRange,
      });

      expect(mapRange).toHaveBeenCalledTimes(1);
      expect(mapRange).toHaveBeenCalledWith(range);
      expect(diagnostics).toEqual([
        {
          code: 'missing-positional-argument',
          message: 'Missing required argument(s): $1',
          severity: DiagnosticSeverity.Error,
          source: 'z-ls',
          range: { start: { line: 3, character: 0 }, end: { line: 3, character: 6 } },
        },
      ]);
    });
  });
});

const fixture = createDiagnosticFixture();
const namedDefinition = '# $option: value\ngreet() { print "$option" }\n';

describe('validateTextDocument', () => {
  describe('静的なkeyや名前のエスケープを照合する場合', () => {
    test('名前付き引数を静的なkeyから照合する', () => {
      expect(fixture.calls('greet option=""\n', namedDefinition)).toEqual([]);
      expect(fixture.calls('greet option=\n', namedDefinition)).toEqual([]);
      expect(fixture.calls('greet "option=value"\n', namedDefinition)).toEqual([]);
    });

    test('名前のエスケープを除いて照合する', () => {
      const argument = 'op\\tion=value';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('二重引用された名前付き引数を解決する場合', () => {
    test('二重引用された名前付き引数を数える', () => {
      const argument = '"option=value with spaces"';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toEqual([]);
    });

    test('二重引用された空の名前付き引数を数える', () => {
      const argument = '"option="';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toEqual([]);
    });

    test('二重引用された動的な値も同じ名前へ対応付ける', () => {
      const argument = '"option=$value"';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('単引用や部分的な引用を含む名前付き引数の場合', () => {
    test('単引用された名前付き引数を数える', () => {
      const argument = "'option=value with spaces'";

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toEqual([]);
    });

    test('名前の途中に引用があっても照合する', () => {
      const argument = 'op"tion"=value';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toEqual([]);
    });

    test('名前と値が別々に引用されても照合する', () => {
      const argument = '"option"="$value"';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toEqual([]);
    });

    test('値だけが引用された名前付き引数を数える', () => {
      const argument = 'option="value"';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('名前付き引数の形式に当てはまらない場合', () => {
    test('別名の名前付き引数では不足を解消しない', () => {
      const argument = '"other=value"';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toMatchObject([
        { code: 'missing-named-argument', message: 'Missing required named argument: option' },
      ]);
    });

    test('数字から始まる名前を名前付き引数にしない', () => {
      const argument = '"9option=value"';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toMatchObject([
        { code: 'missing-named-argument', message: 'Missing required named argument: option' },
      ]);
    });

    test('ハイフンを含む別名では不足を解消しない', () => {
      const argument = '"option-extra=value"';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toMatchObject([
        { code: 'missing-named-argument', message: 'Missing required named argument: option' },
      ]);
    });

    test('等号のない単語では不足を解消しない', () => {
      const argument = '"option"';

      expect(fixture.calls(`greet ${argument}\n`, namedDefinition)).toMatchObject([
        { code: 'missing-named-argument', message: 'Missing required named argument: option' },
      ]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('位置引数と名前付き引数を区別する場合', () => {
    test('引用した名前付き引数を位置引数へ数えない', () => {
      const doc = '# $1: first\n# $option: value\ngreet() { print "$1" "$option" }\n';

      expect(fixture.calls('greet "option=value"\n', doc)).toMatchObject([
        { code: 'missing-positional-argument', message: 'Missing required argument(s): $1' },
      ]);
      expect(fixture.calls('greet "option=$value" first\n', doc)).toEqual([]);
    });

    test('失敗ログの実例を名前付き引数として認識する', () => {
      const doc = '# $message: error message\nz.t.log.failure._handle() { print "$message" }\n';
      const source =
        'z.t.log.failure._handle "message=failed: expected [ $expect_display ] but got [ $actual_display ]"\n';

      expect(fixture.calls(source, doc)).toEqual([]);
    });
  });
});
