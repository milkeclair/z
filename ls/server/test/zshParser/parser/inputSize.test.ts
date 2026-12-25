import { describe, expect, test } from 'vitest';
import { parse, simpleCommandFromItem, sublistFromItem } from './helper';

describe('Parser.parse', () => {
  describe('長い入力を解析する場合', () => {
    test('置換の処理上限が外側へ伝わり、後続をUnknownとして保持する', () => {
      const expression = `${'echo $('.repeat(100)}true${')'.repeat(100)}`;
      const result = parse(`${expression}\necho after\n${expression}`);

      expect(result.diagnostics.map((item) => item.kind)).toEqual(['nestingLimitExceeded']);
      expect(result.ast.body.items.at(-1)?.sublist.kind).toBe('unknown');
    });

    test('alwaysの連鎖にも入れ子上限を適用する', () => {
      const source = `{ : }${' always { : }'.repeat(5000)}`;
      const result = parse(source);

      expect(result.diagnostics.map((item) => item.kind)).toEqual(['nestingLimitExceeded']);
      expect(result.ast.eof.range.end.offset).toBe(source.length);
    });

    test('既定の入れ子上限より下では全体を解析し、上限で一件の診断へ切り替える', () => {
      expect(parse(`${'{ '.repeat(63)}true${'; }'.repeat(63)}`).diagnostics).toEqual([]);
      expect(
        parse(`${'{ '.repeat(64)}true${'; }'.repeat(64)}`).diagnostics.map((item) => item.kind),
      ).toEqual(['nestingLimitExceeded']);
    });

    test('1万引数のcommandを出現順に解析する', () => {
      const count = 10000;
      const args = Array.from({ length: count }, (_, index) => `arg${index}`);
      const result = parse(`echo ${args.join(' ')}`);
      const command = simpleCommandFromItem(result.ast.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments.map((argument) => argument.raw)).toEqual(args);
    });

    test('過度な文法の入れ子を処理上限診断と部分ASTへ変換する', () => {
      const source = `${'{ '.repeat(1000)}echo ok${'; }'.repeat(1000)}`;
      const result = parse(source);

      expect(result.diagnostics.map((item) => item.kind)).toEqual(['nestingLimitExceeded']);
      expect(result.ast.eof.range.end.offset).toBe(source.length);
    });

    test('5000個のcommandを持つpipelineを出現順に解析する', () => {
      const commands = Array.from({ length: 5000 }, (_, index) => `cmd${index}`);
      const result = parse(commands.join(' | '));
      const pipeline = sublistFromItem(result.ast.body.items[0]).first;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.body.items).toHaveLength(1);
      expect(
        [pipeline.first, ...pipeline.rest.map((item) => item.command)].map((command) =>
          command.kind === 'simpleCommand' ? command.syntax.commandName?.value : command.kind,
        ),
      ).toEqual(commands);
    });

    test('5000個のpipelineを持つ論理式を出現順に解析する', () => {
      const commands = Array.from({ length: 5000 }, (_, index) => `cmd${index}`);
      const result = parse(commands.join(' && '));
      const sublist = sublistFromItem(result.ast.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.body.items).toHaveLength(1);
      expect(
        [sublist.first, ...sublist.rest.map((item) => item.pipeline)].map(({ first }) =>
          first.kind === 'simpleCommand' ? first.syntax.commandName?.value : first.kind,
        ),
      ).toEqual(commands);
    });

    test('コメント付き1000関数を再走査の再帰なしで解析する', () => {
      const source = Array.from(
        { length: 1000 },
        (_, index) => `# docs\nf${index}() { print ok }\n`,
      ).join('');
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.body.items).toHaveLength(1000);
      expect(result.ast.comments).toHaveLength(1000);
    });

    test('3000行の入力をスタック上限に達せず解析する', () => {
      const count = 3000;

      const source = 'echo ok\n'.repeat(count);
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.body.items).toHaveLength(count);
      expect(result.ast.eof.range.start.offset).toBe(source.length);
      expect(simpleCommandFromItem(result.ast.body.items[count - 1]).syntax.arguments[0].raw).toBe(
        'ok',
      );
    }, 20000);

    test('10000行の入力をスタック上限に達せず解析する', () => {
      const count = 10000;

      const source = 'echo ok\n'.repeat(count);
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.body.items).toHaveLength(count);
      expect(result.ast.eof.range.start.offset).toBe(source.length);
      expect(simpleCommandFromItem(result.ast.body.items[count - 1]).syntax.arguments[0].raw).toBe(
        'ok',
      );
    }, 20000);

    test('1000の変数参照とリテラルを含む単語を出現順に解析する', () => {
      const raw = '$x-'.repeat(1000);
      const result = parse(`echo ${raw}`);
      const word = simpleCommandFromItem(result.ast.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(word.parts).toHaveLength(2000);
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
      expect(word.parts.at(-1)?.range.end.offset).toBe(raw.length + 5);
    });

    test('1000コマンドを含む置換の内側も元文書の範囲を保持する', () => {
      const raw = 'echo x; '.repeat(1000);
      const result = parse(`echo $(${raw})`);
      const word = simpleCommandFromItem(result.ast.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(word.parts).toHaveLength(1);
      expect(word.parts[0]).toMatchObject({ kind: 'commandSubstitution' });
      const part = word.parts[0];
      if (part.kind !== 'commandSubstitution' || !part.body) {
        throw new Error('コマンド置換ではありません');
      }
      expect(part.body.items).toHaveLength(1000);
      expect(simpleCommandFromItem(part.body.items[0]).syntax.commandName?.range.start.offset).toBe(
        7,
      );
      expect(
        simpleCommandFromItem(part.body.items.at(-1)).syntax.arguments[0].range.end.offset,
      ).toBe(7 + raw.length - 2);
    });

    test('長い単語をスタック上限に達せず解析する', () => {
      const word = 'x'.repeat(20000);
      const result = parse(`echo ${word}\n`);

      expect(result.diagnostics).toEqual([]);
      expect(simpleCommandFromItem(result.ast.body.items[0]).syntax.arguments[0].raw).toBe(word);
    });
  });
});
