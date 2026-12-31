import { describe, expect, test } from 'vitest';
import {
  appendDiagnostics,
  type ParserDiagnostic,
} from '../../../../src/zshParser/parser/diagnostic';
import { rangeFixture } from '../../../support/rangeFixture';

function diagnostic(message: string): ParserDiagnostic {
  return {
    kind: 'unexpectedToken',
    message,
    sourceFile: 'fixture.zsh',
    range: rangeFixture('echo', { start: 0, end: 4 }),
  };
}

describe('appendDiagnostics', () => {
  describe('診断のまとまりをログへ追加する場合', () => {
    test('追加分だけを連結し、以前のログを変更しない', () => {
      const firstItems = [diagnostic('first'), diagnostic('second')];
      const nextItems = [diagnostic('third')];

      const initial = appendDiagnostics(null, firstItems);
      const next = appendDiagnostics(initial, nextItems);

      expect(initial).toEqual({ collect: expect.any(Function), value: firstItems, next: null });
      expect(next).toEqual({ collect: expect.any(Function), value: nextItems, next: initial });
      expect(next?.next).toBe(initial);
    });

    test('追加する診断がなければ既存のログを共有する', () => {
      const initial = appendDiagnostics(null, [diagnostic('first')]);

      expect(appendDiagnostics(initial, [])).toBe(initial);
      expect(appendDiagnostics(null, [])).toBeNull();
    });
  });
});

describe('DiagnosticLog.collect', () => {
  describe('解析が確定した場合', () => {
    test('ログのまとまりの中の順序を保ち、発生した順に診断を返す', () => {
      const first = diagnostic('first');
      const second = diagnostic('second');
      const third = diagnostic('third');
      const log = appendDiagnostics(appendDiagnostics(null, [first, second]), [third]);

      expect(log?.collect()).toEqual([first, second, third]);
      expect(log?.next?.value).toEqual([first, second]);
      expect(appendDiagnostics(null, [])?.collect() ?? []).toEqual([]);
    });
  });
});
