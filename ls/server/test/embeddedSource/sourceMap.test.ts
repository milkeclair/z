import { describe, expect, test } from 'vitest';
import { decodeLiteral, literalValue } from '../../src/embeddedSource/literal';
import {
  codeOffset,
  codeRange,
  codeRanges,
  createCodeSourceMap,
} from '../../src/embeddedSource/sourceMap';
import { numberRange } from '../../src/util/numberRange';
import { createZshFileHydration } from '../../src/zshHydrator';
import { findAll } from '../../src/zshParser/astTraversal/findAll';

const codePrefix = 'code=';

type FileBody = ReturnType<typeof createZshFileHydration>['analysis']['ast']['syntax']['body'];

function codeArgument(body: FileBody, canBeUnclosed = false) {
  const call = findAll(body, 'simpleCommand').find(
    (command) => command.syntax.commandName?.word.raw === 'run',
  );

  if (!call) {
    throw new Error('run expected');
  }

  const word = call.syntax.arguments[0];
  const decoded = decodeLiteral(word, canBeUnclosed);

  if (!decoded) {
    throw new Error('literal required');
  }

  return { word, literal: literalValue(decoded, codePrefix.length) };
}

/** 検査対象のコードを、次の引用されたrunコード引数へ埋め込む。 */
function wrapCode(text: string): string {
  const quoted = `'${text.split("'").join("'\\''")}'`;

  return `run code=${quoted}`;
}

type Layer = {
  readonly file: ReturnType<typeof createZshFileHydration>;
  readonly source: ReturnType<typeof createCodeSourceMap> | undefined;
};

function decodeLayer(previous: Layer): Layer {
  const { word, literal } = codeArgument(previous.file.analysis.ast.syntax.body);

  return {
    source: createCodeSourceMap({ word, literal, parent: previous.source }),
    file: createZshFileHydration({ sourceFile: 'x', file: 'x', content: literal.text }),
  };
}

function physicalSlices(content: string, ranges: ReturnType<typeof codeRanges>): string[] {
  return ranges.map(({ start, end }) => content.slice(start.offset, end.offset));
}

describe('createCodeSourceMap', () => {
  describe('内側のコードを元の位置へ対応付ける場合', () => {
    test('複数段の引用を平坦なmapへ合成する', () => {
      const layers = 4;
      const text = numberRange({ start: 0, end: layers }).reduce(wrapCode, 'missing-command');
      const physical = `print 😀;\r\n${text}\r\n`;

      const initial: Layer = {
        file: createZshFileHydration({ sourceFile: 'x', file: 'x', content: physical }),
        source: undefined,
      };
      const { file, source } = numberRange({ start: 0, end: layers }).reduce(decodeLayer, initial);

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
      const source = createCodeSourceMap(codeArgument(file.analysis.ast.syntax.body));

      const decodedLength = 'greet'.length;
      const range = {
        start: { offset: 0, line: 0, character: 0 },
        end: { offset: decodedLength, line: 0, character: decodedLength },
      };
      const ranges = codeRanges({ source, range });

      expect(physicalSlices(content, ranges)).toEqual(['gr', 'e', 'et']);
      expect(codeRanges({ source, range, maxRanges: 2 })).toHaveLength(2);
      const first = codeRanges({ source, range, maxRanges: 1 });

      expect(first).toHaveLength(1);
      expect(content.slice(first[0].start.offset, first[0].end.offset)).toBe('gr');
      expect(codeRanges({ source, range, maxRanges: 0 })).toEqual([]);
    });
    test('同一の物理範囲に対応するUTF-16単位を一つの断片にして元のspanを維持する', () => {
      const content = String.raw`run code=$'\U0001f600'`;
      const file = createZshFileHydration({ sourceFile: 'x', file: 'x', content });
      const source = createCodeSourceMap(codeArgument(file.analysis.ast.syntax.body));
      const original = structuredClone(source.spans);
      const range = {
        start: { offset: 0, line: 0, character: 0 },
        end: { offset: 2, line: 0, character: 2 },
      };

      expect(physicalSlices(content, codeRanges({ source, range }))).toEqual([
        String.raw`\U0001f600`,
      ]);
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
        const source = createCodeSourceMap(codeArgument(file.analysis.ast.syntax.body, true));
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
      const source = createCodeSourceMap(codeArgument(file.analysis.ast.syntax.body));
      const escaped = '\\x67';
      const start = content.indexOf(escaped);

      expect(codeOffset(source, start)).toBe(0);
      expect(codeOffset(source, start + 2)).toBeNull();
      expect(codeOffset(source, start + escaped.length)).toBe(1);
    });
  });
});
