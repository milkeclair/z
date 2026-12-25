import { describe, expect, test } from 'vitest';
import { commentEvent } from '../../../src/zshHydrator/documentation/commentEvent';
import { Lexer } from '../../../src/zshParser/lexer';
import { Parser } from '../../../src/zshParser/parser';

function comment(source: string) {
  return Parser.parse(Lexer.tokenize(`${source}\n`).tokens).ast.comments[0];
}

describe('commentEvent', () => {
  describe('使用例以外のコメントを読む場合', () => {
    test('セクションの宣言、引数、登録済みdirective、説明を区別する', () => {
      expect(
        commentEvent({ comment: comment('# REPLY: value'), section: null, options: {} }),
      ).toEqual({ kind: 'section', sectionKind: 'reply', indent: 2, text: 'value' });
      expect(
        commentEvent({ comment: comment('# $1: argument'), section: null, options: {} }),
      ).toEqual({ kind: 'parameter' });
      expect(
        commentEvent({ comment: comment('# zls: ignore example'), section: null, options: {} }),
      ).toEqual({ kind: 'directive' });
      expect(commentEvent({ comment: comment('# ordinary'), section: null, options: {} })).toEqual({
        kind: 'text',
        text: 'ordinary',
      });
    });
  });

  describe('使用例の途中でコメントを読む場合', () => {
    test('インデントの深いセクション名や引数・directiveを使用例の本文として扱う', () => {
      const section = { kind: 'example' as const, indent: 2 };

      expect(commentEvent({ comment: comment('#   return: 1'), section, options: {} })).toEqual({
        kind: 'text',
        text: '  return: 1',
      });
      expect(commentEvent({ comment: comment('# $1: example'), section, options: {} })).toEqual({
        kind: 'text',
        text: '$1: example',
      });
      expect(
        commentEvent({ comment: comment('# zls: ignore example'), section, options: {} }),
      ).toEqual({ kind: 'text', text: 'zls: ignore example' });
    });

    test('同じインデントの宣言は次のセクションとして読み取る', () => {
      const section = { kind: 'example' as const, indent: 2 };

      expect(commentEvent({ comment: comment('# return: 0'), section, options: {} })).toEqual({
        kind: 'section',
        sectionKind: 'returns',
        indent: 2,
        text: '0',
      });
    });
  });
});
