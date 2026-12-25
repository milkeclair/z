import { describe, expect, test } from 'vitest';
import { argumentDiagnostics } from '../../src/diagnostics/argumentDiagnostics';
import { emptyDeclarations } from '../../src/diagnostics/declarations';
import { emptyShellEnvironment } from '../../src/diagnostics/shellEnvironment';
import { documentedParameters } from '../../src/functionResolution/documentedParameters';
import { hydrateFixture } from '../support/hydrateFixture';

describe('argumentDiagnostics', () => {
  describe('名前付き引数を照合する場合', () => {
    test('同じ名前を複数回指定しても位置引数として数えない', () => {
      const file = hydrateFixture({
        file: 'sample.zsh',
        content: '# $1: first\n# $option: value\nhelper() { : }\nhelper option=one option=two\n',
      });
      const call = file.analysis.ast.syntax.body.items.at(-1)?.sublist;
      const command = call?.kind === 'sublist' ? call.first.first : null;

      if (command?.kind !== 'simpleCommand' || command.syntax.commandName?.value !== 'helper') {
        throw new Error('helper call required');
      }

      const diagnostics = argumentDiagnostics({
        call: {
          words: command.syntax.arguments,
          range: command.syntax.commandName?.range ?? command.range,
        },
        parameters: documentedParameters(file.indexes.definitions[0]),
        context: {
          declarations: emptyDeclarations(),
          environment: emptyShellEnvironment(),
          projectRoot: '',
        },
        mapRange: (range) => range,
      });

      expect(diagnostics).toMatchObject([{ code: 'missing-positional-argument' }]);
      expect(diagnostics[0].message).toBe('Missing required argument(s): $1');
    });
  });
});
