import { describe, expect, test } from 'vitest';
import { directivesOf } from '../../src/zshHydrator/directivesOf';
import { documentationOf } from '../../src/zshHydrator/documentationOf';
import { hydrateFixture } from '../support/hydrateFixture';
import { documentedFile } from './documentedFile';

describe('hydrateZshFile', () => {
  describe('関数文書の引数と返却情報を付加する場合', () => {
    test('例示内のタグを実際の引数と区別し、文書の節を保持する', () => {
      const result = documentedFile();
      const documentation = documentationOf(result.indexes.definitions[0]);

      expect(documentation?.parameters).toMatchObject([
        {
          parameter: { kind: 'positional', position: 1, description: 'file path', optional: false },
        },
        {
          parameter: {
            kind: 'named',
            name: 'verbose',
            description: 'verbose mode',
            optional: true,
          },
        },
        {
          parameter: {
            kind: 'rest',
            name: '@',
            description: 'remaining arguments',
            optional: false,
          },
        },
      ]);
      expect(documentation?.sections.reply?.text).toBe('result');
      expect(documentation?.sections.returns?.text).toBe('0|1');
      expect(documentation?.sections.examples[0].text).toContain('$2: example only');
    });
  });
});

describe('hydrateZshFile', () => {
  describe('関数文書のタグと使用例を解釈する場合', () => {
    test('タブで区切った引数コメントを元の範囲とともに付加する', () => {
      const source = '#\t$1: positional\n# $name?\t:\tnamed\nhelper() { : }\n';
      const result = hydrateFixture({ file: 'x', content: source });
      const documentation = documentationOf(result.indexes.definitions[0]);

      expect(result.analysis.diagnostics.documentation).toEqual([]);
      expect(documentation?.parameters).toMatchObject([
        { parameter: { kind: 'positional', position: 1, description: 'positional' } },
        { parameter: { kind: 'named', name: 'name', optional: true, description: 'named' } },
      ]);

      for (const parameter of documentation?.parameters ?? []) {
        expect(
          source.slice(
            parameter.syntax.markerRange.start.offset,
            parameter.syntax.markerRange.end.offset,
          ),
        ).toBe(parameter.parameter.kind === 'positional' ? '$1' : '$name');
      }
    });

    test('example内のインデントした見出しから節を切り替えない', () => {
      const source = [
        '# example:',
        '#   REPLY: example output',
        '#   $1: example argument',
        '#   zls: ignore example',
        'helper() { : }',
      ].join('\n');
      const result = hydrateFixture({ file: 'x', content: source });
      const documentation = documentationOf(result.indexes.definitions[0]);

      expect(documentation?.parameters).toEqual([]);
      expect(documentation?.sections.reply).toBeNull();
      expect(documentation?.sections.examples[0].text).toContain('REPLY: example output');
      expect(result.analysis.ast.comments.flatMap(directivesOf)).toEqual([]);
    });
  });
});
