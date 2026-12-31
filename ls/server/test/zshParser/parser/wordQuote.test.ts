import { describe, expect, test } from 'vitest';
import type { WordPartNode } from '../../../src/zshParser/ast';
import { listItem } from '../../support/listItem';
import { wordSpelling } from '../../support/wordSpelling';
import { parse } from './helper';

/** 元文書の座標から単語の断片を復元し、ASTのrawとは独立して検証する。 */
function partsSource(source: string, parts: readonly WordPartNode[]): string {
  return parts.map((part) => source.slice(part.range.start.offset, part.range.end.offset)).join('');
}

function variableReferenceNames(parts: readonly WordPartNode[]): readonly string[] {
  return parts.flatMap((part) => (part.kind === 'variableReference' ? [part.name.value] : []));
}

/** 引用方法の分類と旧フラグが残っていないことを確認する。 */
function expectQuoteKind(raw: string, kind: 'none' | 'mixed'): void {
  const command = listItem(parse(`echo ${raw}`).ast.syntax.body.items[0]).simple;
  const word = command.syntax.arguments[0];

  expect(word.quoteKind).toBe(kind);
  expect(word).not.toHaveProperty('quoted');
}

/** 変数参照の名前と元文書・構文ノードの表記が一致することを確認する。 */
function expectReferenceProjection(word: string, names: readonly string[]): void {
  const source = `echo ${word}\n`;
  const result = parse(source);
  const argument = listItem(result.ast.syntax.body.items[0]).simple.syntax.arguments[0];

  expect(result.diagnostics).toEqual([]);
  expect(argument.raw).toBe(word);
  expect(variableReferenceNames(argument.parts)).toEqual(names);
  expect(wordSpelling(argument.parts)).toBe(word);
  expect(partsSource(source, argument.parts)).toBe(word);
}

describe('Parser.parse', () => {
  describe('単語の引用方法を分類する場合', () => {
    test('引用なしの単語は引用方法noneで表現する', () => {
      expectQuoteKind('plain', 'none');
    });

    test('異なる引用方法を含む単語はmixedで表現する', () => {
      expectQuoteKind(`'one'"two"`, 'mixed');
    });
  });

  describe('引用やエスケープと変数参照を識別する場合', () => {
    test('単引用部分の変数を除外して二重引用部分だけを読む', () => {
      expectReferenceProjection(`pre'$a'"$b"`, ['b']);
    });

    test('エスケープされたドル記号を変数参照にしない', () => {
      expectReferenceProjection(String.raw`"a\$literal $real"`, ['real']);
    });

    test('空白エスケープ後の変数参照を読む', () => {
      expectReferenceProjection(String.raw`a\ b$var`, ['var']);
    });

    test('二重引用符のエスケープ後も変数を読む', () => {
      expectReferenceProjection(String.raw`"a\"$real"`, ['real']);
    });

    test('バックスラッシュのエスケープ後も変数を読む', () => {
      expectReferenceProjection(String.raw`"\\$real"`, ['real']);
    });

    test('通常文字へのバックスラッシュの後も変数を読む', () => {
      expectReferenceProjection(String.raw`"\q$real"`, ['real']);
    });

    test('ANSI引用部分を除外して後続の変数を読む', () => {
      expectReferenceProjection(String.raw`$'it\'s $literal'"$real"`, ['real']);
    });
  });
});
