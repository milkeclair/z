import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { globSync } from 'glob';
import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../src/zshParser/lexer';
import { Parser } from '../../../src/zshParser/parser';
import { astContractViolations } from './contractViolations';

const repoRoot = resolve(__dirname, '../../../../..');
const files = globSync('**/*.zsh', {
  cwd: repoRoot,
  nodir: true,
  ignore: ['.git/**', 'ls/node_modules/**', 'plans/**'],
}).toSorted();

describe('Parser.parse', () => {
  describe('リポジトリ内のZshファイルを解析する場合', () => {
    test('検証対象のzshファイルが存在する', () => {
      expect(files.length).toBeGreaterThan(0);
    });

    test('全ファイルのtoken・座標・raw・構造・共有参照が一致する', () => {
      const failures = files.flatMap((file) => {
        const sourceFile = resolve(repoRoot, file);
        const input = readFileSync(sourceFile, 'utf8');

        const lexed = Lexer.tokenize(input, { sourceFile });
        const parsed = Parser.parse(lexed.tokens, { sourceFile, path: sourceFile });

        return [
          ...lexed.diagnostics.map((diagnostic) => ({ file, phase: 'lexer', diagnostic })),
          ...parsed.diagnostics.map((diagnostic) => ({ file, phase: 'parser', diagnostic })),
          ...astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source: input }).map(
            (diagnostic) => ({
              file,
              phase: 'contract',
              diagnostic,
            }),
          ),
        ];
      });

      expect(failures).toEqual([]);
    });
  });
});
