import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import { resolveFunction } from '../../src/functionResolution/resolve';
import { projectFileFunctions } from '../../src/refreshFunctions/projectFileFunctions';
import { createZshFileHydration } from '../../src/zshHydrator';
import { findAll } from '../../src/zshParser/astTraversal/findAll';

describe('resolveFunction', () => {
  describe('外側の埋め込みスコープから関数を解決する場合', () => {
    test('内側の位置ではなく外側の埋め込み元の位置に最も近い定義を返す', () => {
      const sourceFile = 'example.zsh';
      const outer = createZshFileHydration({
        sourceFile,
        file: sourceFile,
        content: 'helper() { : }\nprint code\nhelper() { : }\n',
      });
      const targets = projectFileFunctions(outer);
      const commands = findAll(outer.analysis.ast, 'simpleCommand');
      const anchor = commands.find((command) => command.syntax.commandName?.value === 'print')
        ?.syntax.arguments[0];

      if (!anchor) {
        throw new Error('embedded source required');
      }

      const definitions = targets.get('helper');

      if (!definitions) {
        throw new Error('function targets required');
      }

      const target = resolveFunction({
        projectTargets: targets,
        name: 'helper',
        location: {
          uri: pathToFileURL(sourceFile).href,
          offset: 100,
          scope: {
            targets: new Map(),
            offsetInParent: anchor.range.start.offset,
            parent: { targets, offsetInParent: anchor.range.start.offset },
          },
        },
      });

      expect(target).toBe(definitions[0]);
    });
  });
});
