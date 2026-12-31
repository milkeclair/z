import { describe, expect, test } from 'vitest';
import { directivesOf } from '../../src/zshHydrator/directivesOf';
import { hydrateFixture } from '../support/hydrateFixture';
import { commentContaining } from './commentFixture';
import { documentedFile } from './documentedFile';

describe('hydrateZshFile', () => {
  describe('制御コメントの開始を判別する場合', () => {
    test('例示中の制御コメントを除外し実コメントの指示だけを保持する', () => {
      const result = documentedFile();
      const comments = result.analysis.ast.comments;
      const example = commentContaining(comments, 'ignore example');
      const real = commentContaining(comments, 'ignore real');

      expect(example && directivesOf(example)).toEqual([]);
      expect(real && directivesOf(real)).toMatchObject([
        { namespace: 'zls', invocation: { command: 'ignore', arguments: [{ value: 'real' }] } },
      ]);
    });

    test('ハッシュ直後がタブでも制御コメントを読む', () => {
      const comment = '#\tzls:\tignore\trule\tother';

      const source = `${comment}\nhelper() { : }\n`;
      const result = hydrateFixture({ file: 'x', content: source });
      const directives = result.analysis.ast.comments.flatMap(directivesOf);

      expect(directives).toMatchObject([
        {
          namespace: 'zls',
          invocation: {
            command: 'ignore',
            arguments: [
              { value: 'rule', raw: 'rule' },
              { value: 'other', raw: 'other' },
            ],
          },
        },
      ]);

      for (const argument of directives[0]?.invocation?.arguments ?? []) {
        expect(source.slice(argument.range.start.offset, argument.range.end.offset)).toBe(
          argument.raw,
        );
      }
    });
  });
});

describe('hydrateZshFile', () => {
  describe('名前空間の区切りを読む場合', () => {
    test('namespace直後がタブでも制御コメントを読む', () => {
      const comment = '# zls:\tignore\trule\tother';

      const source = `${comment}\nhelper() { : }\n`;
      const result = hydrateFixture({ file: 'x', content: source });
      const directives = result.analysis.ast.comments.flatMap(directivesOf);

      expect(directives).toMatchObject([
        {
          namespace: 'zls',
          invocation: {
            command: 'ignore',
            arguments: [
              { value: 'rule', raw: 'rule' },
              { value: 'other', raw: 'other' },
            ],
          },
        },
      ]);

      for (const argument of directives[0]?.invocation?.arguments ?? []) {
        expect(source.slice(argument.range.start.offset, argument.range.end.offset)).toBe(
          argument.raw,
        );
      }
    });
  });
});

describe('hydrateZshFile', () => {
  describe('独自の名前空間を登録する場合', () => {
    test('登録したnamespaceだけを実コメントから解釈する', () => {
      const result = hydrateFixture({
        file: 'x',
        content: 'echo "# custom: ignore string"\n# prose custom: ignore\n# custom: ignore rule\n',
        options: { directiveNamespaces: ['custom'] },
      });

      expect(result.analysis.ast.comments.flatMap(directivesOf)).toMatchObject([
        { namespace: 'custom', invocation: { command: 'ignore', arguments: [{ value: 'rule' }] } },
      ]);
    });
  });
});
