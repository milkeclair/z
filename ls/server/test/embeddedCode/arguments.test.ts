import { describe, expect, test } from 'vitest';
import { codeArguments } from '../../src/embeddedCode/arguments';
import { documentationOf } from '../../src/zshHydrator/documentationOf';
import { hydrateFixture } from '../support/hydrateFixture';
import { isolatedResolutionContext } from '../support/isolatedResolutionContext';

function createArgumentInput(documentation: string, call: string) {
  const file = hydrateFixture({
    file: 'arguments.zsh',
    content: `${documentation}\nrun_code() { : }\n${call}\n`,
  });
  const target = file.indexes.definitions[0];
  const callSublist = file.analysis.ast.syntax.body.items[1]?.sublist;
  const command = callSublist?.kind === 'sublist' ? callSublist.first.first : null;

  if (
    !target ||
    command?.kind !== 'simpleCommand' ||
    command.syntax.commandName?.word.raw !== 'run_code'
  ) {
    throw new Error('コード引数の定義と呼び出しが必要です');
  }

  return {
    words: command.syntax.arguments,
    parameters: (documentationOf(target)?.parameters ?? []).map(({ parameter }) => parameter),
  };
}

describe('codeArguments', () => {
  describe('静的な名前付き引数を含む場合', () => {
    test('名前付きコード引数から接頭辞を除いたコードを返す', () => {
      const { words, parameters } = createArgumentInput(
        '# $code [code]: commands',
        "run_code code='print ok'",
      );
      const context = isolatedResolutionContext();

      const result = codeArguments({ words, parameters, context });

      expect(result.arguments).toMatchObject([
        { kind: 'code', source: { text: 'print ok' }, prefix: 'code=' },
      ]);
      const first = result.arguments[0];

      expect(first.kind === 'code' && first.source.spans[0]).toEqual({ start: 6, end: 7 });
    });

    test('名前付き引数を数えず二番目の位置引数を選ぶ', () => {
      const { words, parameters } = createArgumentInput(
        '# $1: label\n# $2 [code]: commands\n# $mode?: mode',
        "run_code mode=fast label 'print ok'",
      );
      const context = isolatedResolutionContext();

      const result = codeArguments({ words, parameters, context });

      expect(result.arguments).toMatchObject([
        { kind: 'code', source: { text: 'print ok' }, prefix: '' },
      ]);
    });
  });
});

describe('codeArguments', () => {
  describe('対応する引数を確定できない場合', () => {
    test('動的な名前付き引数で後続の位置引数の対応を失わない', () => {
      const { words, parameters } = createArgumentInput(
        '# $1 [code]: positional commands\n# $code [code]: named commands',
        "run_code code=$values 'print ok'",
      );
      const context = isolatedResolutionContext();
      const result = codeArguments({ words, parameters, context });

      expect(result.arguments).toMatchObject([
        { kind: 'code', source: { text: 'print ok' }, prefix: '' },
      ]);
    });

    test('契約外の名前付き形式を位置引数として扱う', () => {
      const { words, parameters } = createArgumentInput(
        '# $1 [code]: commands',
        "run_code other='print ok'",
      );
      const context = isolatedResolutionContext();
      const result = codeArguments({ words, parameters, context });

      expect(result.arguments).toMatchObject([
        { kind: 'code', source: { text: 'other=print ok' }, prefix: '' },
      ]);
    });

    test('位置引数の個数が不明でも後続の名前付き引数を選ぶ', () => {
      const { words, parameters } = createArgumentInput(
        '# $1 [code]: positional commands\n# $code [code]: named commands',
        "run_code $values 'not-static' code='print ok'",
      );
      const context = isolatedResolutionContext();

      const result = codeArguments({ words, parameters, context });

      expect(result.arguments).toMatchObject([
        { kind: 'code', source: { text: 'print ok' }, prefix: 'code=' },
      ]);
    });
  });
});

describe('codeArguments', () => {
  describe('許可値や未完成の文字列を扱う場合', () => {
    test('許可値に一致する文字列をコードとして返さない', () => {
      const { words, parameters } = createArgumentInput(
        "# $code [code | 'noop']: commands",
        "run_code code='noop'",
      );
      const context = isolatedResolutionContext();

      const result = codeArguments({ words, parameters, context });

      expect(result.arguments).toEqual([]);
    });

    test('編集用の指定があれば閉じていない引用も返す', () => {
      const { words, parameters } = createArgumentInput('# $1 [code]: commands', "run_code 'print");
      const context = isolatedResolutionContext();

      const complete = codeArguments({ words, parameters, context });
      const editing = codeArguments({ words, parameters, context, maxText: 1024, mode: 'editing' });

      expect(complete.arguments).toEqual([]);
      expect(editing.arguments).toMatchObject([
        { kind: 'code', source: { text: 'print\n', unterminated: true } },
      ]);
    });
  });
});

describe('codeArguments', () => {
  describe('複数のコード引数で予算を共有する場合', () => {
    test('一番目で使った文字数を二番目の残り予算へ反映する', () => {
      const firstArgument = "'print first'";
      const { words, parameters } = createArgumentInput(
        '# $@ [code]: commands',
        `run_code ${firstArgument} 'print second'`,
      );
      const context = isolatedResolutionContext();

      const result = codeArguments({ words, parameters, context, maxText: 15 });

      expect(result.arguments).toMatchObject([
        { kind: 'code', source: { text: 'print first' } },
        { kind: 'limit' },
      ]);
      expect(result.inspected).toBe(firstArgument.length);
    });
  });
});
