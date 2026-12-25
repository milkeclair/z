import { describe, expect, test } from 'vitest';
import { createZshFileHydration, documentationOf } from '../../../src/zshHydrator';

function hydrate(comment: string) {
  const content = `${comment}\nhelper() { : }\n`;
  const file = createZshFileHydration({
    sourceFile: 'parameters.zsh',
    file: 'parameters.zsh',
    content,
  });

  return { content, file, documentation: documentationOf(file.indexes.definitions[0]) };
}

describe('parseFunctionDocumentation', () => {
  describe('引数の型アノテーションを読む場合', () => {
    test('名前付き引数にcode型と任意指定を付加する', () => {
      const comment = '# $behavior? [code]: commands to execute';
      const kind = 'named';
      const optional = true;

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters).toMatchObject([
        { parameter: { kind, optional, code: [], description: 'commands to execute' } },
      ]);
      const parameter = result.documentation?.parameters[0];

      expect(
        parameter &&
          result.content.slice(
            parameter.syntax.range.start.offset,
            parameter.syntax.range.end.offset,
          ),
      ).toBe(comment);
    });

    test('位置引数にcode型を付加する', () => {
      const comment = '# $1 [code]: commands to execute';
      const kind = 'positional';
      const optional = false;

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters).toMatchObject([
        { parameter: { kind, optional, code: [], description: 'commands to execute' } },
      ]);
      const parameter = result.documentation?.parameters[0];

      expect(
        parameter &&
          result.content.slice(
            parameter.syntax.range.start.offset,
            parameter.syntax.range.end.offset,
          ),
      ).toBe(comment);
    });

    test('可変長引数にcode型と任意指定を付加する', () => {
      const comment = '# $@? [code]: commands to execute';
      const kind = 'rest';
      const optional = true;

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters).toMatchObject([
        { parameter: { kind, optional, code: [], description: 'commands to execute' } },
      ]);
      const parameter = result.documentation?.parameters[0];

      expect(
        parameter &&
          result.content.slice(
            parameter.syntax.range.start.offset,
            parameter.syntax.range.end.offset,
          ),
      ).toBe(comment);
    });

    test('タブ区切りの宣言にもcode型を付加する', () => {
      const comment = '# $behavior?\t[code]\t:\tcommands to execute';
      const kind = 'named';
      const optional = true;

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters).toMatchObject([
        { parameter: { kind, optional, code: [], description: 'commands to execute' } },
      ]);
      const parameter = result.documentation?.parameters[0];

      expect(
        parameter &&
          result.content.slice(
            parameter.syntax.range.start.offset,
            parameter.syntax.range.end.offset,
          ),
      ).toBe(comment);
    });

    test('codeと許可する文字列のunionを保持する', () => {
      const result = hydrate(
        '# $behavior? [code | \'call_original\' | "disabled"]: commands to execute',
      );

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters[0].parameter).toMatchObject({
        code: ['call_original', 'disabled'],
      });
    });

    test('引用されていない許可値を文書診断にする', () => {
      const comment = '# $code [code | unquoted]: commands';

      expect(hydrate(comment).file.analysis.diagnostics.documentation).toMatchObject([
        { kind: 'invalidParameterDoc' },
      ]);
    });

    test('閉じていない許可値を文書診断にする', () => {
      const comment = "# $code [code | 'unfinished]: commands";

      expect(hydrate(comment).file.analysis.diagnostics.documentation).toMatchObject([
        { kind: 'invalidParameterDoc' },
      ]);
    });

    test('通常の説明文へ型を追加しない', () => {
      const result = hydrate('# $text?: [code] is ordinary description text');

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters[0].parameter.code).toBeNull();
      expect(result.documentation?.parameters[0].parameter.description).toBe(
        '[code] is ordinary description text',
      );
    });

    test('未対応の型を文書診断にする', () => {
      const comment = '# $code [unknown]: commands';

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.parser).toEqual([]);
      expect(result.file.analysis.diagnostics.documentation).toMatchObject([
        { kind: 'invalidParameterDoc' },
      ]);
    });

    test('閉じ角括弧のない型を文書診断にする', () => {
      const comment = '# $code [code commands';

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.parser).toEqual([]);
      expect(result.file.analysis.diagnostics.documentation).toMatchObject([
        { kind: 'invalidParameterDoc' },
      ]);
    });

    test('コロンのない型宣言を文書診断にする', () => {
      const comment = '# $code [code] commands';

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.parser).toEqual([]);
      expect(result.file.analysis.diagnostics.documentation).toMatchObject([
        { kind: 'invalidParameterDoc' },
      ]);
    });

    test('example内の型宣言を引数へ混ぜない', () => {
      const result = hydrate('# example:\n#   $code [code]: example only');

      expect(result.documentation?.parameters).toEqual([]);
      expect(result.documentation?.sections.examples[0].text).toContain('[code]');
    });
  });
});
