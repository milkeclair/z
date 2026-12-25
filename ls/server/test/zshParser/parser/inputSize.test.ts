import { describe, expect, test } from 'vitest';
import { numberedInputs, parse, simpleCommandFromItem, sublistFromItem } from './helper';

const INPUT_TIMEOUT_MS = 20_000;

function expectedCommand(name: string) {
  return { kind: 'simpleCommand', syntax: { commandName: { value: name } } };
}

describe('Parser.parse', () => {
  describe('入れ子の処理上限に達する場合', () => {
    test('置換の処理上限が外側へ伝わり、後続をUnknownとして保持する', () => {
      const substitutionDepth = 100;
      const expression = `${'echo $('.repeat(substitutionDepth)}true${')'.repeat(substitutionDepth)}`;
      const result = parse(`${expression}\necho after\n${expression}`);

      expect(result.diagnostics).toMatchObject([{ kind: 'nestingLimitExceeded' }]);
      expect(result.ast.syntax.body.items.at(-1)?.sublist.kind).toBe('unknown');
    });

    test('alwaysの連鎖にも入れ子上限を適用する', () => {
      const chainedClauses = 5000;
      const source = `{ : }${' always { : }'.repeat(chainedClauses)}`;
      const result = parse(source);

      expect(result.diagnostics).toMatchObject([{ kind: 'nestingLimitExceeded' }]);
      expect(result.ast.syntax.eof.range.end.offset).toBe(source.length);
    });

    test('既定の入れ子上限より下では全体を解析し、上限で一件の診断へ切り替える', () => {
      const defaultNestingLimit = 64;
      const belowLimit = defaultNestingLimit - 1;
      const accepted = `${'{ '.repeat(belowLimit)}true${'; }'.repeat(belowLimit)}`;
      const rejected = `${'{ '.repeat(defaultNestingLimit)}true${'; }'.repeat(defaultNestingLimit)}`;

      expect(parse(accepted).diagnostics).toEqual([]);
      expect(parse(rejected).diagnostics).toMatchObject([{ kind: 'nestingLimitExceeded' }]);
    });

    test('過度な文法の入れ子を処理上限診断と部分ASTへ変換する', () => {
      const excessiveDepth = 1000;
      const source = `${'{ '.repeat(excessiveDepth)}echo ok${'; }'.repeat(excessiveDepth)}`;
      const result = parse(source);

      expect(result.diagnostics).toMatchObject([{ kind: 'nestingLimitExceeded' }]);
      expect(result.ast.syntax.eof.range.end.offset).toBe(source.length);
    });
  });

  describe('長いcommand列を解析する場合', () => {
    test('1万引数のcommandを出現順に解析する', () => {
      const count = 10000;
      const args = numberedInputs({ prefix: 'arg', count });
      const result = parse(`echo ${args.join(' ')}`);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments.map((argument) => argument.raw)).toEqual(args);
    });

    test('5000個のcommandを持つpipelineを出現順に解析する', () => {
      const commands = numberedInputs({ prefix: 'cmd', count: 5000 });
      const result = parse(commands.join(' | '));
      const pipeline = sublistFromItem(result.ast.syntax.body.items[0]).first;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      const expected = commands.map(expectedCommand);

      expect(pipeline.first).toMatchObject(expected[0]);
      expect(pipeline.rest).toMatchObject(expected.slice(1).map((command) => ({ command })));
    });

    test('5000個のpipelineを持つ論理式を出現順に解析する', () => {
      const commands = numberedInputs({ prefix: 'cmd', count: 5000 });
      const result = parse(commands.join(' && '));
      const sublist = sublistFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      const expected = commands.map(expectedCommand);

      expect(sublist.first.first).toMatchObject(expected[0]);
      expect(sublist.rest).toMatchObject(
        expected.slice(1).map((first) => ({ pipeline: { first } })),
      );
    });
  });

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
        const count = 3000;

        const source = 'echo ok\n'.repeat(count);
        const result = parse(source);

        expect(result.diagnostics).toEqual([]);
        expect(result.ast.syntax.body.items).toHaveLength(count);
        expect(result.ast.syntax.eof.range.start.offset).toBe(source.length);
        expect(
          simpleCommandFromItem(result.ast.syntax.body.items[count - 1]).syntax.arguments[0].raw,
        ).toBe('ok');
      },
      INPUT_TIMEOUT_MS,
    );

    test(
      '10000行の入力をスタック上限に達せず解析する',
      () => {
        const count = 10000;

        const source = 'echo ok\n'.repeat(count);
        const result = parse(source);

        expect(result.diagnostics).toEqual([]);
        expect(result.ast.syntax.body.items).toHaveLength(count);
        expect(result.ast.syntax.eof.range.start.offset).toBe(source.length);
        expect(
          simpleCommandFromItem(result.ast.syntax.body.items[count - 1]).syntax.arguments[0].raw,
        ).toBe('ok');
      },
      INPUT_TIMEOUT_MS,
    );
  });

  describe('長い単語と置換を解析する場合', () => {
    test('1000の変数参照とリテラルを含む単語を出現順に解析する', () => {
      const repetitions = 1000;
      const raw = '$x-'.repeat(repetitions);
      const result = parse(`echo ${raw}`);
      const word = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(word.parts).toHaveLength(repetitions * 2);
      expect(
        word.parts
          .map((part) =>
            raw.slice(
              part.range.start.offset - word.range.start.offset,
              part.range.end.offset - word.range.start.offset,
            ),
          )
          .join(''),
      ).toBe(raw);
      expect(word.parts.at(-1)?.range.end.offset).toBe('echo '.length + raw.length);
    });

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
