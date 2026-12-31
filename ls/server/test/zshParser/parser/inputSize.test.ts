import { describe, expect, test } from 'vitest';
import { numberedInputs } from '../../support/numberedInputs';
import { parse, simpleCommandFromItem, sublistFromItem } from './helper';

const INPUT_TIMEOUT_MS = 20_000;

function expectedCommand(name: string) {
  return { kind: 'simpleCommand', syntax: { commandName: { value: name } } };
}

/** 各演算子を含め、長いコマンドの連結を独立した期待値として組み立てる。 */
function expectedPipeline(commands: readonly string[]) {
  return {
    first: expectedCommand(commands[0]),
    rest: commands.slice(1).map((name) => ({
      operator: { type: 'pipe' },
      command: expectedCommand(name),
    })),
  };
}

function expectedLogicalList(commands: readonly string[]) {
  return {
    first: { first: expectedCommand(commands[0]) },
    rest: commands.slice(1).map((name) => ({
      operator: { type: 'andIf' },
      pipeline: { first: expectedCommand(name) },
    })),
  };
}

/** 全行を読み終えて、末尾のコマンドとEOFの原文位置まで保持する。 */
function expectCompleteLines(count: number): void {
  const source = 'echo ok\n'.repeat(count);
  const result = parse(source);

  expect(result.diagnostics).toEqual([]);
  expect(result.ast.syntax.body.items).toHaveLength(count);
  expect(result.ast.syntax.eof.range.start.offset).toBe(source.length);
  expect(
    simpleCommandFromItem(result.ast.syntax.body.items[count - 1]).syntax.arguments[0].raw,
  ).toBe('ok');
}

describe('Parser.parse', () => {
  describe('長いcommand列を解析する場合', () => {
    test('1万引数のcommandを出現順に解析する', () => {
      const count = 10000;
      const args = numberedInputs({ prefix: 'arg', count });
      const result = parse(`echo ${args.join(' ')}`);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      const actual: string[] = [];

      for (const argument of command.syntax.arguments) {
        actual.push(argument.raw);
      }

      expect(actual).toEqual(args);
    });

    test('5000個のcommandを持つpipelineを出現順に解析する', () => {
      const commands = numberedInputs({ prefix: 'cmd', count: 5000 });
      const result = parse(commands.join(' | '));
      const pipeline = sublistFromItem(result.ast.syntax.body.items[0]).first;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(pipeline).toMatchObject(expectedPipeline(commands));
    });

    test('5000個のpipelineを持つ論理式を出現順に解析する', () => {
      const commands = numberedInputs({ prefix: 'cmd', count: 5000 });
      const result = parse(commands.join(' && '));
      const sublist = sublistFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(sublist).toMatchObject(expectedLogicalList(commands));
    });
  });
});

describe('Parser.parse', () => {
  describe('長いソースファイルを解析する場合', () => {
    test('コメント付き1000関数を再走査の再帰なしで解析する', () => {
      const functionCount = 1000;
      const source = numberedInputs({
        prefix: '# docs\nf',
        count: functionCount,
        suffix: '() { print ok }\n',
      }).join('');
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(functionCount);
      expect(result.ast.comments).toHaveLength(functionCount);
    });

    test(
      '3000行の入力をスタック上限に達せず解析する',
      () => {
        const lineCount = 3000;

        expectCompleteLines(lineCount);
      },
      INPUT_TIMEOUT_MS,
    );

    test(
      '10000行の入力をスタック上限に達せず解析する',
      () => {
        const lineCount = 10000;

        expectCompleteLines(lineCount);
      },
      INPUT_TIMEOUT_MS,
    );
  });
});

describe('Parser.parse', () => {
  describe('多数の展開を含む単語を読む場合', () => {
    test('1000の変数参照とリテラルを含む単語を出現順に解析する', () => {
      const repetitions = 1000;
      const raw = '$x-'.repeat(repetitions);
      const result = parse(`echo ${raw}`);
      const word = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(word.parts).toHaveLength(repetitions * 2);
      const slices: string[] = [];

      for (const part of word.parts) {
        slices.push(
          raw.slice(
            part.range.start.offset - word.range.start.offset,
            part.range.end.offset - word.range.start.offset,
          ),
        );
      }

      expect(slices.join('')).toBe(raw);
      expect(word.parts.at(-1)?.range.end.offset).toBe('echo '.length + raw.length);
    });
  });
});

describe('Parser.parse', () => {
  describe('多数のコマンドを含む置換を読む場合', () => {
    test('1000コマンドを含む置換の内側も元文書の範囲を保持する', () => {
      const commandCount = 1000;
      const raw = 'echo x; '.repeat(commandCount);
      const result = parse(`echo $(${raw})`);
      const word = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(word.parts).toHaveLength(1);
      expect(word.parts[0]).toMatchObject({ kind: 'commandSubstitution' });
      const part = word.parts[0];

      if (part.kind !== 'commandSubstitution' || !part.body) {
        throw new Error('コマンド置換ではありません');
      }

      expect(part.body.items).toHaveLength(commandCount);
      expect(simpleCommandFromItem(part.body.items[0]).syntax.commandName?.range.start.offset).toBe(
        'echo $('.length,
      );
      expect(
        simpleCommandFromItem(part.body.items.at(-1)).syntax.arguments[0].range.end.offset,
      ).toBe('echo $('.length + raw.trimEnd().length - ';'.length);
    });
  });
});

describe('Parser.parse', () => {
  describe('非常に長い単語を読む場合', () => {
    test('長い単語をスタック上限に達せず解析する', () => {
      const wordLength = 20000;
      const word = 'x'.repeat(wordLength);
      const result = parse(`echo ${word}\n`);

      expect(result.diagnostics).toEqual([]);
      expect(simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0].raw).toBe(
        word,
      );
    });
  });
});
