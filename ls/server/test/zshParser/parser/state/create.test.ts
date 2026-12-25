import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { collectDiagnostics } from '../../../../src/zshParser/parser/diagnostic';
import { createParseState } from '../../../../src/zshParser/parser/state/create';

describe('createParseState', () => {
  describe('終端トークンを含まない入力から状態を生成する場合', () => {
    test('正規化したトークン列と同じ終端トークンをsourceに保持する', () => {
      const sourceFile = 'example.zsh';
      const tokens = Lexer.tokenize('print ok', { sourceFile }).tokens.slice(0, -1);

      const state = createParseState(tokens);

      expect(state.source.sourceFile).toBe(sourceFile);
      expect(state.source.tokens.slice(0, -1)).toEqual(tokens);
      expect(state.source.eof.kind).toBe('eof');
      expect(state.source.eof).toBe(state.source.tokens.at(-1));
      expect(state.index).toBe(0);
      expect(collectDiagnostics(state.observations.diagnostics)).toEqual([]);
    });
  });
});
