import { describe, expect, test } from 'vitest';
import { commandFromItem, parse, printBody } from '../../helper';

describe('Parser.parse', () => {
  describe('caseの比較対象やパターンがない場合', () => {
    test('caseの比較対象不足を診断する', () => {
      const source = 'case ; in *) :;; esac';

      const semicolon = source.indexOf(';');

      const result = parse(source);
      expect(result.diagnostics).toEqual([
        expect.objectContaining({
          kind: 'unexpectedToken',
          message: 'Expected case subject',
          range: {
            start: { offset: semicolon, line: 0, character: semicolon },
            end: { offset: semicolon + 1, line: 0, character: semicolon + 1 },
          },
        }),
      ]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'caseCommand',
        subject: null,
        arms: [{ patterns: [{ raw: '*' }], body: { items: [expect.any(Object)] } }],
        outerSyntax: { keywords: { close: { start: { offset: source.indexOf('esac') } } } },
      });
    });

    test('caseのパターン不足を診断する', () => {
      const source = 'case x in ) :;; esac';

      const result = parse(source);
      const patternEnd = source.indexOf(')');

      expect(result.diagnostics).toEqual([
        expect.objectContaining({
          kind: 'unexpectedToken',
          message: 'Expected case pattern',
          range: {
            start: { offset: patternEnd, line: 0, character: patternEnd },
            end: { offset: patternEnd + 1, line: 0, character: patternEnd + 1 },
          },
        }),
      ]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'caseCommand',
        subject: { raw: 'x' },
        arms: [{ patterns: [], terminator: { operator: ';;' } }],
        outerSyntax: { keywords: { close: { start: { offset: source.indexOf('esac') } } } },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('caseの終端演算子を省略する場合', () => {
    test('caseの終端演算子が省略された分岐を保持する', () => {
      const result = parse('case x in x) :; esac');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);

      if (command.kind !== 'caseCommand') {
        throw new Error('case command required');
      }

      expect(command.arms[0].terminator).toBeNull();
    });
  });
});

describe('Parser.parse', () => {
  describe('caseに複数のパターンがある場合', () => {
    test('caseの複数patternと各終端を区別する', () => {
      const source = 'case "$x" in a|b) print one ;& c) print two ;| *) print end ;; esac';
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'caseCommand') {
        throw new Error('case command required');
      }

      expect(command.subject?.raw).toBe('"$x"');
      expect(command.arms).toMatchObject([
        {
          patterns: [{ raw: 'a' }, { raw: 'b' }],
          terminator: { operator: ';&' },
          body: printBody('one'),
        },
        { patterns: [{ raw: 'c' }], terminator: { operator: ';|' }, body: printBody('two') },
        { patterns: [{ raw: '*' }], terminator: { operator: ';;' }, body: printBody('end') },
      ]);
      const terminators: (string | null)[] = [];

      for (const arm of command.arms) {
        const terminator = arm.terminator;
        terminators.push(
          terminator
            ? source.slice(terminator.range.start.offset, terminator.range.end.offset)
            : null,
        );
      }

      expect(terminators).toEqual([';&', ';|', ';;']);
    });
  });
});
