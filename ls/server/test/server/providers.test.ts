import { describe, expect, test } from 'vitest';
import { openLanguageProject } from './languageProject';
import { LspTimeout } from './timeouts';

async function openNavigationProject(content: string) {
  const project = await openLanguageProject({
    file: '日本語 name.zsh',
    definition: '# Greeting\n# $1: first\n# $2: second\n  function greet { : }\n',
  });
  await project.client.documents.open(project.caller, content);

  return project;
}

/** コマンド名でない位置では、定義要求とhover要求のどちらにも結果を返さない。 */
async function expectNoNavigation(content: string): Promise<void> {
  const { client, caller, definitionAt, hoverAt } = await openNavigationProject('greet');
  expect(await definitionAt({ line: 0, character: 'gr'.length })).not.toBeNull();
  await client.documents.edit(caller, { content });
  const position = { line: 0, character: content.indexOf('greet') + 'gr'.length };

  expect(await definitionAt(position)).toBeNull();
  expect(await hoverAt(position)).toBeNull();
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('定義とhoverを要求する場合', () => {
    test('一般名の呼び出しに対して正確な定義位置を返す', async () => {
      const { definitionAt, definitionUri } = await openNavigationProject('greet "hello\nworld" ');
      const location = await definitionAt({ line: 0, character: 'gr'.length });

      expect(location).toEqual({
        uri: definitionUri,
        range: {
          start: { line: 3, character: '  function '.length },
          end: { line: 3, character: '  function greet'.length },
        },
      });
    });

    test('文字列内の名前では定義とhoverを返さない', async () => {
      await expectNoNavigation('print "greet"');
    });

    test('コメント内の名前では定義とhoverを返さない', async () => {
      await expectNoNavigation('# greet');
    });

    test('リダイレクト先では定義とhoverを返さない', async () => {
      await expectNoNavigation('print > greet');
    });

    test('builtinの呼び出しでは同名関数の定義とhoverを返さない', async () => {
      await expectNoNavigation('builtin greet');
    });
  });

  describe('引数の情報を要求する場合', () => {
    test('複数行の引数の次にある引数の情報を返す', async () => {
      const { signatureAt } = await openNavigationProject('greet "hello\nworld" ');
      const signature = await signatureAt({ line: 1, character: 'world" '.length });

      expect(signature).toMatchObject({
        activeParameter: 1,
        signatures: [
          {
            parameters: [
              { documentation: { value: 'first' } },
              { documentation: { value: 'second' } },
            ],
          },
        ],
      });
    });

    test('コマンド置換内の引数の情報を返す', async () => {
      const { client, caller, signatureAt } = await openNavigationProject('builtin greet');
      await expect(signatureAt({ line: 0, character: 'builtin greet'.length })).resolves.toBeNull();
      await client.documents.edit(caller, { content: 'print "$(greet x )"' });

      expect(await signatureAt({ line: 0, character: 'print "$(greet x '.length })).toMatchObject({
        activeParameter: 1,
      });
    });
  });
});
