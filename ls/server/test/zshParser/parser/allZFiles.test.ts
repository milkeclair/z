import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { globSync } from 'glob';
import { describe, expect, test } from 'vitest';
import { parseSource } from '../../support/parseSource';
import { astContractViolations } from './contractViolations';

const repoRoot = resolve(__dirname, '../../../../..');
const files = globSync('**/*.zsh', {
  cwd: repoRoot,
  nodir: true,
  ignore: ['.git/**', 'ls/node_modules/**', 'plans/**'],
}).toSorted();

function isTestFile(file: string): boolean {
  return /^test[/\\]/.test(file);
}

const testFiles = files.filter(isTestFile);
const implementationFiles = files.filter((file) => !isTestFile(file));

/** ファイル単位で解析診断と構文木の契約を独立に確認する。 */
function fileFailures(file: string) {
  const sourceFile = resolve(repoRoot, file);
  const input = readFileSync(sourceFile, 'utf8');
  const parsed = parseSource(input, sourceFile);

  return [
    ...parsed.lexerDiagnostics.map((diagnostic) => ({ file, phase: 'lexer', diagnostic })),
    ...parsed.diagnostics.map((diagnostic) => ({ file, phase: 'parser', diagnostic })),
    ...astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source: input }).map(
      (diagnostic) => ({ file, phase: 'contract', diagnostic }),
    ),
  ];
}

describe('Parser.parse', () => {
  describe('リポジトリ内の実装Zshファイルを解析する場合', () => {
    test('実装の字句・座標・raw・構造・共有参照が一致する', () => {
      expect(implementationFiles.length).toBeGreaterThan(0);
      const failures = implementationFiles.flatMap(fileFailures);

      expect(failures).toEqual([]);
    });
  });

  describe('リポジトリ内のテストZshファイルを解析する場合', () => {
    test('テストDSLを含む字句・座標・raw・構造・共有参照が一致する', () => {
      expect(testFiles.length).toBeGreaterThan(0);
      const failures = testFiles.flatMap(fileFailures);

      expect(failures).toEqual([]);
    });
  });
});
