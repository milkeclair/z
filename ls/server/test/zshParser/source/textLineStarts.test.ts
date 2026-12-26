import { describe, expect, test } from 'vitest';
import { textLineStarts } from '../../../src/zshParser/source/textLineStarts';

describe('textLineStarts', () => {
  describe('UTF-16の行頭を索引化する場合', () => {
    test('CRLF、単独CR、LFと絵文字が混在しても行頭の位置を返す', () => {
      const first = '😀\r\n';
      const second = 'x\r';
      const third = 'y\n';
      const text = `${first}${second}${third}z`;
      const secondEnd = first.length + second.length;

      expect(textLineStarts(text)).toEqual([0, first.length, secondEnd, secondEnd + third.length]);
    });

    test('空の原文の先頭を保持する', () => {
      expect(textLineStarts('')).toEqual([0]);
    });

    test('末尾の改行の直後も行頭として保持する', () => {
      const crlf = '\r\n';
      const text = `${crlf}${crlf}\r`;

      expect(textLineStarts(text)).toEqual([0, crlf.length, crlf.length * 2, text.length]);
    });
  });
});
