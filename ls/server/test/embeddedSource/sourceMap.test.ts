import { describe, expect, test } from 'vitest';
import { decodeLiteral } from '../../src/embeddedSource/literal';
import { type CodeSourceMap, flattenSourceMap } from '../../src/embeddedSource/sourceMap';
import { decodeCodeFixture } from '../support/decodeCodeFixture';
import { hydrateFixture } from '../support/hydrateFixture';
import { rangeFixture } from '../support/rangeFixture';
import { requireFirstCommand } from '../support/requireFirstCommand';

type FileBody = ReturnType<typeof hydrateFixture>['analysis']['ast']['syntax']['body'];

function codeArgument(body: FileBody, mode: Parameters<typeof decodeCodeFixture>[1] = 'complete') {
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

  return { word, literal: decodeCodeFixture(word, mode) };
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

function physicalSlices(
  content: string,
  ranges: ReturnType<CodeSourceMap['originalSegments']>,
): string[] {
  return ranges.map(({ start, end }) => content.slice(start.offset, end.offset));
}

describe('flattenSourceMap', () => {
  describe('内側のコードを元の位置へ対応付ける場合', () => {
    test('名前付きprefixを除去しても元のspanを保持する', () => {
      const content = "run code='missing'\n";
      const file = hydrateFixture({ file: 'literal.zsh', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body));
      const range = source.originalRange(
        rangeFixture('missing', { start: 0, end: 'missing'.length }),
      );

      expect(content.slice(range.start.offset, range.end.offset)).toBe('missing');
      expect(range.start.character).toBe(10);
    });

    test('ANSI escapeと複数行を元の文字列位置へ戻す', () => {
      const content = `${String.raw`  run $'print ok\n\x6dissing'`}\n`;
      const file = hydrateFixture({ file: 'literal.zsh', content });
      const word = requireFirstCommand(file.analysis.ast.syntax.body).syntax.arguments[0];
      const literal = decodeLiteral(word);

      if (!literal) {
        throw new Error('static literal expected');
      }

      const start = literal.text.indexOf('missing');
      const range = flattenSourceMap({ word, literal }).originalRange({
        start: { offset: start, line: 1, character: 0 },
        end: { offset: start + 'missing'.length, line: 1, character: 7 },
      });

      expect(content.slice(range.start.offset, range.end.offset)).toBe(String.raw`\x6dissing`);
      expect(range.start.line).toBe(0);
    });

    test('複数段の引用を平坦なmapへ合成する', () => {
      const layers = 4;
      const nesting = Array.from({ length: layers });
      const text = nesting.reduce<string>(wrapCode, 'missing-command');
      const physical = `print 😀;\r\n${text}\r\n`;

      const initial: Layer = {
        file: hydrateFixture({ file: 'x', content: physical }),
        source: undefined,
      };
      const { file, source } = nesting.reduce<Layer>(decodeLayer, initial);

      if (!source) {
        throw new Error('source map expected');
      }

      const command = requireFirstCommand(file.analysis.ast.syntax.body);
      const range = source.originalRange(command.range);

      expect(physical.slice(range.start.offset, range.end.offset)).toBe('missing-command');
      expect(range.start.line).toBe(1);
      expect(source.coordinates.spans).toHaveLength('missing-command'.length);
      expect(source.coordinates.origin.line).toBe(1);
    });
  });
});

describe('originalSegments', () => {
  describe('引用部分を物理的な範囲へ分ける場合', () => {
    test('引用の接続部分を色分けの範囲へ含めず、上限で断片数を抑える', () => {
      const content = "run code='gr'e'et'";
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body));

      const decodedLength = 'greet'.length;
      const range = rangeFixture('greet', { start: 0, end: decodedLength });
      const ranges = source.originalSegments(range);

      expect(physicalSlices(content, ranges)).toEqual(['gr', 'e', 'et']);
      expect(source.originalSegments(range, 2)).toHaveLength(2);
      const first = source.originalSegments(range, 1);

      expect(first).toHaveLength(1);
      expect(content.slice(first[0].start.offset, first[0].end.offset)).toBe('gr');
      expect(source.originalSegments(range, 0)).toEqual([]);
    });
    test('同一の物理範囲に対応するUTF-16単位を一つの断片にして元のspanを維持する', () => {
      const content = String.raw`run code=$'\U0001f600'`;
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body));
      const original = structuredClone(source.coordinates.spans);
      const range = rangeFixture('😀', { start: 0, end: '😀'.length });

      expect(physicalSlices(content, source.originalSegments(range))).toEqual([
        String.raw`\U0001f600`,
      ]);
      expect(source.coordinates.spans).toEqual(original);
    });
  });
});

describe('decodedOffset', () => {
  describe('空の引用とエスケープ中の位置を区別する場合', () => {
    test('空の引用の内側を位置0へ対応付ける', () => {
      const content = "run code=''";
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body, 'editing'));
      const point = content.indexOf("'") + 1;

      expect(source.decodedOffset(point)).toBe(0);
      expect(source.originalRange(rangeFixture('', { start: 0, end: 0 })).start.offset).toBe(point);
    });

    test('未完成の引用の内側も位置0へ対応付ける', () => {
      const content = "run code='";
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body, 'editing'));
      const point = content.indexOf("'") + 1;

      expect(source.decodedOffset(point)).toBe(0);
      expect(source.originalRange(rangeFixture('', { start: 0, end: 0 })).start.offset).toBe(point);
    });

    test('escapeの途中に対応するコード位置を作らない', () => {
      const content = "run code=$'\\x67reet'";
      const file = hydrateFixture({ file: 'x', content });
      const source = flattenSourceMap(codeArgument(file.analysis.ast.syntax.body));
      const escaped = '\\x67';
      const start = content.indexOf(escaped);

      expect(source.decodedOffset(start)).toBe(0);
      expect(source.decodedOffset(start + 2)).toBeNull();
      expect(source.decodedOffset(start + escaped.length)).toBe(1);
    });
  });
});
