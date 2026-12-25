import { describe, expect, test } from 'vitest';
import { decodeLiteral, literalValue } from '../../src/embeddedSource/literal';
import {
  codeOffset,
  codeRange,
  codeRanges,
  createCodeSourceMap,
} from '../../src/embeddedSource/sourceMap';
import { numberRange } from '../../src/util/collections';
import { createZshFileHydration } from '../../src/zshHydrator';
import { findAll } from '../../src/zshParser/astTraversal/findAll';

describe('createCodeSourceMap', () => {
  describe('内側のコードを元の位置へ対応付ける場合', () => {
    test('複数段の引用を平坦なmapへ合成する', () => {
      const quote = (value: string) => `'${value.split("'").join("'\\''")}'`;
      const text = numberRange(0, 4).reduce((text) => `run code=${quote(text)}`, 'missing-command');
      const physical = `print 😀;\r\n${text}\r\n`;

      type Layer = {
        readonly file: ReturnType<typeof createZshFileHydration>;
        readonly source: ReturnType<typeof createCodeSourceMap> | undefined;
      };

      const initial: Layer = {
        file: createZshFileHydration({ sourceFile: 'x', file: 'x', content: physical }),
        source: undefined,
      };
      const { file, source } = numberRange(0, 4).reduce<Layer>((previous) => {
        const call = findAll(previous.file.analysis.ast, 'simpleCommand').find(
          (command) => command.syntax.commandName?.word.raw === 'run',
        );

        if (!call) {
          throw new Error('run expected');
        }

        const word = call.syntax.arguments[0];
        const decoded = decodeLiteral(word);

        if (!decoded) {
          throw new Error('literal expected');
        }

        const value = literalValue(decoded, 5);

        return {
          source: createCodeSourceMap({ word, literal: value, parent: previous.source }),
          file: createZshFileHydration({ sourceFile: 'x', file: 'x', content: value.text }),
        };
      }, initial);

      if (!source) {
        throw new Error('source map expected');
      }

      const command = findAll(file.analysis.ast, 'simpleCommand')[0];
      const range = codeRange(source, command.range);

      expect(physical.slice(range.start.offset, range.end.offset)).toBe('missing-command');
      expect(range.start.line).toBe(1);
      expect(source.spans).toHaveLength('missing-command'.length);
      expect(source.origin.line).toBe(1);
    });
  });
});

describe('codeRanges', () => {
  describe('引用部分を物理的な範囲へ分ける場合', () => {
    test('引用の接続部分を色分けの範囲へ含めず、上限で断片数を抑える', () => {
      const content = "run code='gr'e'et'";
      const file = createZshFileHydration({ sourceFile: 'x', file: 'x', content });
      const word = findAll(file.analysis.ast, 'simpleCommand')[0].syntax.arguments[0];
      const decoded = decodeLiteral(word);

      if (!decoded) {
        throw new Error('literal required');
      }

      const source = createCodeSourceMap({ word, literal: literalValue(decoded, 5) });
      const range = {
        start: { offset: 0, line: 0, character: 0 },
        end: { offset: 5, line: 0, character: 5 },
      };
      const ranges = codeRanges({ source, range });

      expect(ranges.map((range) => content.slice(range.start.offset, range.end.offset))).toEqual([
        'gr',
        'e',
        'et',
      ]);
      expect(codeRanges({ source, range, maxRanges: 2 })).toHaveLength(2);
      const first = codeRanges({ source, range, maxRanges: 1 });

      expect(first).toHaveLength(1);
      expect(content.slice(first[0].start.offset, first[0].end.offset)).toBe('gr');
      expect(codeRanges({ source, range, maxRanges: 0 })).toEqual([]);
    });
    test('同一の物理範囲に対応するUTF-16単位を一つの断片にして元のspanを維持する', () => {
      const content = String.raw`run code=$'\U0001f600'`;
      const file = createZshFileHydration({ sourceFile: 'x', file: 'x', content });
      const word = findAll(file.analysis.ast, 'simpleCommand')[0].syntax.arguments[0];
      const decoded = decodeLiteral(word);

      if (!decoded) {
        throw new Error('literal required');
      }

      const source = createCodeSourceMap({ word, literal: literalValue(decoded, 5) });
      const original = source.spans.map((span) => ({ ...span }));
      const range = {
        start: { offset: 0, line: 0, character: 0 },
        end: { offset: 2, line: 0, character: 2 },
      };

      expect(
        codeRanges({ source, range }).map(({ start, end }) =>
          content.slice(start.offset, end.offset),
        ),
      ).toEqual([String.raw`\U0001f600`]);
      expect(source.spans).toEqual(original);
    });
  });
});

describe('codeOffset', () => {
  describe('空の引用とエスケープ中の位置を区別する場合', () => {
    test('空の値・未完引用符とescape途中のカーソルを区別する', () => {
      for (const raw of ["code=''", "code='"]) {
        const content = `run ${raw}`;
        const file = createZshFileHydration({ sourceFile: 'x', file: 'x', content });
        const word = findAll(file.analysis.ast, 'simpleCommand')[0].syntax.arguments[0];
        const decoded = decodeLiteral(word, true);

        if (!decoded) {
          throw new Error('literal required');
        }

        const source = createCodeSourceMap({ word, literal: literalValue(decoded, 5) });
        const point = content.indexOf("'") + 1;

        expect(codeOffset(source, point)).toBe(0);
        expect(
          codeRange(source, {
            start: { offset: 0, line: 0, character: 0 },
            end: { offset: 0, line: 0, character: 0 },
          }).start.offset,
        ).toBe(point);
      }

      const content = "run code=$'\\x67reet'";
      const file = createZshFileHydration({ sourceFile: 'x', file: 'x', content });
      const word = findAll(file.analysis.ast, 'simpleCommand')[0].syntax.arguments[0];
      const decoded = decodeLiteral(word);

      if (!decoded) {
        throw new Error('literal required');
      }

      const source = createCodeSourceMap({ word, literal: literalValue(decoded, 5) });
      const start = content.indexOf('\\x67');

      expect(codeOffset(source, start)).toBe(0);
      expect(codeOffset(source, start + 2)).toBeNull();
      expect(codeOffset(source, start + 4)).toBe(1);
    });
  });
});
