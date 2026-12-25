import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { collectDiagnostics } from '../../../../src/zshParser/parser/diagnostic';
import { createParseState } from '../../../../src/zshParser/parser/state/create';

describe('createParseState', () => {
  describe('終端トークンを含まない入力から状態を生成する場合', () => {
    test('正規化したトークン列と同じ終端トークンをsourceに保持する', () => {
      const sourceFile = 'example.zsh';
      const tokens = Lexer.tokenize('print ok', { sourceFile }).tokens.slice(0, -1);

      const parseState = createParseState(tokens);

      expect(parseState.source.sourceFile).toBe(sourceFile);
      expect(parseState.source.tokens.slice(0, -1)).toEqual(tokens);
      expect(parseState.source.eof.kind).toBe('eof');
      expect(parseState.source.eof).toBe(parseState.source.tokens.at(-1));
      expect(parseState.index).toBe(0);
      expect(collectDiagnostics(parseState.observations.diagnostics)).toEqual([]);
    });
  });
});
