import { describe, expect, test } from 'vitest';
import { argumentDiagnostics } from '../../src/diagnostics/argumentDiagnostics';
import { emptyDeclarations } from '../../src/diagnostics/declarations';
import { emptyShellEnvironment } from '../../src/diagnostics/shellEnvironment';
import { documentedParameters } from '../../src/functionResolution/documentedParameters';
import { createZshFileHydration } from '../../src/zshHydrator';
import { findAll } from '../../src/zshParser/astTraversal/findAll';

describe('argumentDiagnostics', () => {
  describe('名前付き引数を照合する場合', () => {
    test('同じ名前を複数回指定しても位置引数として数えない', () => {
      const file = createZshFileHydration({
        sourceFile: 'sample.zsh',
        file: 'sample.zsh',
        content: '# $1: first\n# $option: value\nhelper() { : }\nhelper option=one option=two\n',
      });
      const command = findAll(file.analysis.ast, 'simpleCommand').at(-1);

      if (!command) {
        throw new Error('command required');
      }

      const diagnostics = argumentDiagnostics({
        call: {
          words: command.syntax.arguments,
          range: command.syntax.commandName?.range ?? command.range,
        },
        parameters: documentedParameters(file.definitions[0]),
        context: {
          declarations: emptyDeclarations(),
          environment: emptyShellEnvironment(),
          projectRoot: '',
        },
        mapRange: (range) => range,
      });

      expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
        'missing-positional-argument',
      ]);
      expect(diagnostics[0].message).toBe('Missing required argument(s): $1');
    });
  });
});
