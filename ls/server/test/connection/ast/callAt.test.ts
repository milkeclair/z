import { describe, expect, test } from 'vitest';
import { callAt } from '../../../src/connection/ast/callAt';
import { parseSource } from '../../support/parseSource';
import { requireFirstCommand } from '../../support/requireFirstCommand';

describe('callAt', () => {
  describe('構文経路から呼び出しを選択する場合', () => {
    test('置換内のコマンドは外側ではなく最も内側の呼び出しを返す', () => {
      const outer = requireFirstCommand(parseSource('print $(greet)').ast.syntax.body);
      const word = outer.syntax.arguments[0];
      const substitution = word.parts[0];

      if (substitution.kind !== 'commandSubstitution' || !substitution.body) {
        throw new Error('command substitution required');
      }

      const inner = requireFirstCommand(substitution.body);

      expect(inner.syntax.commandName?.value).toBe('greet');
      expect(callAt([outer, word, substitution, inner])).toBe(inner);
    });

    test('リダイレクト内では外側のコマンドを返さない', () => {
      const outer = requireFirstCommand(parseSource('print >path').ast.syntax.body);
      const redirect = outer.syntax.redirects[0];

      if (!redirect.target) {
        throw new Error('redirect target required');
      }

      expect(redirect.target.raw).toBe('path');
      expect(callAt([outer, redirect, redirect.target])).toBeNull();
    });

    test('空のコマンド置換では外側のコマンドを返さない', () => {
      const outer = requireFirstCommand(parseSource('print "$()"').ast.syntax.body);
      const word = outer.syntax.arguments[0];
      const substitution = word.parts[1];

      expect(substitution.kind).toBe('commandSubstitution');
      expect(callAt([outer, word, substitution])).toBeNull();
    });
  });
});
