import { describe, expect, test } from 'vitest';
import { documentationOf } from '../../../src/zshHydrator/documentationOf';
import { hydrateFixture } from '../../support/hydrateFixture';

function hydrate(comment: string) {
  const content = `${comment}\nhelper() { : }\n`;
  const file = hydrateFixture({
    file: 'parameters.zsh',
    content,
  });

  const documentation = documentationOf(file.indexes.definitions[0]);
  const range = documentation?.parameters[0]?.syntax.range;

  return {
    file,
    documentation,
    firstParameterText: range && content.slice(range.start.offset, range.end.offset),
  };
}

describe('parseFunctionDocumentation', () => {
  describe('引数のcode型と原文範囲を保持する場合', () => {
    test('名前付き引数にcode型と任意指定を付加する', () => {
      const comment = '# $behavior? [code]: commands to execute';
      const kind = 'named';

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters).toMatchObject([
        {
          parameter: {
            kind,
            optional: true,
            annotation: { code: [] },
            description: 'commands to execute',
          },
        },
      ]);
      expect(result.firstParameterText).toBe(comment);
    });

    test('位置引数にcode型を付加する', () => {
      const comment = '# $1 [code]: commands to execute';
      const kind = 'positional';

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters).toMatchObject([
        {
          parameter: {
            kind,
            optional: false,
            annotation: { code: [] },
            description: 'commands to execute',
          },
        },
      ]);
      expect(result.firstParameterText).toBe(comment);
    });

    test('可変長引数にcode型と任意指定を付加する', () => {
      const comment = '# $@? [code]: commands to execute';
      const kind = 'rest';

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters).toMatchObject([
        {
          parameter: {
            kind,
            optional: true,
            annotation: { code: [] },
            description: 'commands to execute',
          },
        },
      ]);
      expect(result.firstParameterText).toBe(comment);
    });

    test('タブ区切りの宣言にもcode型を付加する', () => {
      const comment = '# $behavior?\t[code]\t:\tcommands to execute';
      const kind = 'named';

      const result = hydrate(comment);

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters).toMatchObject([
        {
          parameter: {
            kind,
            optional: true,
            annotation: { code: [] },
            description: 'commands to execute',
          },
        },
      ]);
      expect(result.firstParameterText).toBe(comment);
    });
  });

  describe('許可値のunionを読む場合', () => {
    test('codeと許可する文字列のunionを保持する', () => {
      const result = hydrate(
        '# $behavior? [code | \'call_original\' | "disabled"]: commands to execute',
      );

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters[0].parameter).toMatchObject({
        annotation: { code: ['call_original', 'disabled'] },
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
  });

  describe('不正な型宣言を診断する場合', () => {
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
  });

  describe('型アノテーション以外の文書を読む場合', () => {
    test('通常の説明文へ型を追加しない', () => {
      const result = hydrate('# $text?: [code] is ordinary description text');

      expect(result.file.analysis.diagnostics.documentation).toEqual([]);
      expect(result.documentation?.parameters[0].parameter.annotation.code).toBeNull();
      expect(result.documentation?.parameters[0].parameter.description).toBe(
        '[code] is ordinary description text',
      );
    });

    test('example内の型宣言を引数へ混ぜない', () => {
      const result = hydrate('# example:\n#   $code [code]: example only');

      expect(result.documentation?.parameters).toEqual([]);
      expect(result.documentation?.sections.examples[0].text).toContain('[code]');
    });
  });
});
