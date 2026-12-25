import { describe, expect, test } from 'vitest';
import { type DecodeMode, decodeLiteral, literalValue } from '../../src/embeddedSource/literal';
import {
  codeOffset,
  codeRange,
  codeRanges,
  flattenSourceMap,
} from '../../src/embeddedSource/sourceMap';
import { numberRange } from '../../src/util/numberRange';
import { hydrateFixture } from '../support/hydrateFixture';
import { requireFirstCommand } from '../support/requireFirstCommand';

const codePrefix = 'code=';

type FileBody = ReturnType<typeof hydrateFixture>['analysis']['ast']['syntax']['body'];

function codeArgument(body: FileBody, mode: DecodeMode = 'complete') {
  const call = body.items
    .map(({ sublist }) => (sublist.kind === 'sublist' ? sublist.first.first : null))
    .find(
      (command) =>
        command?.kind === 'simpleCommand' && command.syntax.commandName?.word.raw === 'run',
    );

  if (call?.kind !== 'simpleCommand') {
    throw new Error('run expected');
  }

  const word = call.syntax.arguments[0];
  const decoded = decodeLiteral(word, mode);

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
  readonly file: ReturnType<typeof hydrateFixture>;
  readonly source: ReturnType<typeof flattenSourceMap> | undefined;
};

function decodeLayer(previous: Layer): Layer {
  const { word, literal } = codeArgument(previous.file.analysis.ast.syntax.body);

  return {
    source: flattenSourceMap({ word, literal, parent: previous.source }),
    file: hydrateFixture({ file: 'x', content: literal.text }),
  };
}

function physicalSlices(content: string, ranges: ReturnType<typeof codeRanges>): string[] {
  return ranges.map(({ start, end }) => content.slice(start.offset, end.offset));
}

describe('flattenSourceMap', () => {
  describe('内側のコードを元の位置へ対応付ける場合', () => {
    test('複数段の引用を平坦なmapへ合成する', () => {
      const layers = 4;
      const text = numberRange({ start: 0, end: layers }).reduce(wrapCode, 'missing-command');
      const physical = `print 😀;\r\n${text}\r\n`;

      const initial: Layer = {
        file: hydrateFixture({ file: 'x', content: physical }),
        source: undefined,
      };
      const { file, source } = numberRange({ start: 0, end: layers }).reduce(decodeLayer, initial);

      if (!source) {
        throw new Error('source map expected');
      }

      const command = requireFirstCommand(file.analysis.ast.syntax.body);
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
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body));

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
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body));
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
    test('空の引用の内側を位置0へ対応付ける', () => {
      const content = "run code=''";
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body, 'editing'));
      const point = content.indexOf("'") + 1;

      expect(codeOffset(source, point)).toBe(0);
      expect(
        codeRange(source, {
          start: { offset: 0, line: 0, character: 0 },
          end: { offset: 0, line: 0, character: 0 },
        }).start.offset,
      ).toBe(point);
    });

    test('未完成の引用の内側も位置0へ対応付ける', () => {
      const content = "run code='";
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body, 'editing'));
      const point = content.indexOf("'") + 1;

      expect(codeOffset(source, point)).toBe(0);
      expect(
        codeRange(source, {
          start: { offset: 0, line: 0, character: 0 },
          end: { offset: 0, line: 0, character: 0 },
        }).start.offset,
      ).toBe(point);
    });

    test('escapeの途中に対応するコード位置を作らない', () => {
      const content = "run code=$'\\x67reet'";
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body));
      const escaped = '\\x67';
      const start = content.indexOf(escaped);

      expect(codeOffset(source, start)).toBe(0);
      expect(codeOffset(source, start + 2)).toBeNull();
      expect(codeOffset(source, start + escaped.length)).toBe(1);
    });
  });
});
