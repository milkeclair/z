import { describe, expect, test, vi } from 'vitest';
import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { argumentDiagnostics, type CallArguments } from '../../src/diagnostics/argumentDiagnostics';
import { documentedParameters } from '../../src/functionResolution/documentedParameters';
import { hydrateFixture } from '../support/hydrateFixture';
import { isolatedResolutionContext } from '../support/isolatedResolutionContext';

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

      const range = command.syntax.commandName.range;
      const mapRange = vi
        .fn<(value: CallArguments['range']) => CallArguments['range']>()
        .mockReturnValue(range);
      const diagnostics = argumentDiagnostics({
        call: { words: command.syntax.arguments, range },
        parameters: documentedParameters(file.indexes.definitions[0]),
        context: isolatedResolutionContext(),
        mapRange,
      });

      expect(mapRange).toHaveBeenCalledTimes(1);
      expect(mapRange).toHaveBeenCalledWith(range);
      expect(diagnostics).toEqual([
        {
          code: 'missing-positional-argument',
          message: 'Missing required argument(s): $1',
          severity: DiagnosticSeverity.Error,
          source: 'z-ls',
          range: { start: { line: 3, character: 0 }, end: { line: 3, character: 6 } },
        },
      ]);
    });
  });
});
