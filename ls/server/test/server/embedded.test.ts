import { describe, expect, test } from 'vitest';
import { CompletionRequest, CompletionResolveRequest } from 'vscode-languageserver/node';
import { CompletionFixture } from './completionFixture';
import { DiagnosticFixture } from './diagnosticFixture';
import { openLanguageProject } from './languageProject';
import { LspTimeout } from './timeouts';

function openEmbeddedProject() {
  return openLanguageProject({
    definition: [
      "# $code? [code | 'noop']: commands",
      'run_code() { : }',
      '# Greeting',
      '# $1: value',
      'greet() { : }',
      '',
    ].join('\n'),
  });
}

const EmptySemanticTokens = { data: [] };

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('コード引数の編集支援を要求する場合', () => {
    test('code引数の診断を元の文字列へ返し、許可値と型アノテーションの編集を反映する', async () => {
      const { client, caller, definitionUri } = await openLanguageProject({
        file: 'code.zsh',
        definition: '# $code? [code | \'call_original\']: commands\nrun_code() { print "$code" }\n',
        isolatedShell: true,
      });
      const request = DiagnosticFixture.request(client.connection, caller);

      const source = "run_code code='fixture_embedded_missing'\n";
      await client.documents.open(caller, source);

      expect(await request()).toMatchObject({
        items: [
          {
            code: 'undefined-command',
            range: { start: { line: 0, character: source.indexOf('fixture_embedded_missing') } },
          },
        ],
      });
      await client.documents.edit(caller, { content: 'run_code code=call_original\n' });

      expect(await request()).toMatchObject({ items: [] });
      await client.documents.edit(caller, { content: source });
      await client.documents.open(
        definitionUri,
        '# $code?: ordinary text\nrun_code() { print "$code" }\n',
      );

      expect(await request()).toMatchObject({ items: [] });
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('コード引数の補完を要求する場合', () => {
    test('完成した引用と編集途中の引用の補完範囲を返す', async () => {
      const { caller: uri, client } = await openEmbeddedProject();

      const prefix = 'gr';
      const initialContent = `run_code code='${prefix}'\n`;
      const start = initialContent.indexOf(prefix);
      const end = start + prefix.length;
      await client.documents.open(uri, initialContent);
      const items = await client.documents.completions(uri, end);

      expect(CompletionFixture.atLabel(items, 'greet')).toMatchObject({
        textEdit: {
          newText: 'greet',
          range: {
            start: { line: 0, character: start },
            end: { line: 0, character: end },
          },
        },
      });

      const incomplete = `run_code code='${prefix}`;
      await client.documents.edit(uri, { content: incomplete });

      expect(await client.documents.completions(uri, incomplete.length)).toContainEqual(
        expect.objectContaining({ label: 'greet' }),
      );
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('コード引数の関数と引数情報を参照する場合', () => {
    test('編集後のコードでhover・定義・署名と外側の型情報を返す', async () => {
      const {
        definitionUri,
        caller: uri,
        client,
        hoverAt,
        definitionAt,
        signatureAt,
      } = await openEmbeddedProject();

      const prefix = 'gr';
      const initialContent = `run_code code='${prefix}'\n`;
      await client.documents.open(uri, initialContent);
      expect(
        await client.documents.completions(uri, initialContent.indexOf(prefix) + prefix.length),
      ).toContainEqual(expect.objectContaining({ label: 'greet' }));

      const argumentContent = "run_code code='greet value'\n";
      await client.documents.edit(uri, { content: argumentContent });
      const position = { line: 0, character: argumentContent.indexOf('greet') + 2 };

      expect(await hoverAt(position)).toMatchObject({
        contents: { value: expect.stringContaining('Greeting') },
      });
      expect(await definitionAt(position)).toMatchObject({ uri: definitionUri });
      expect(
        await signatureAt({ line: 0, character: argumentContent.indexOf('value') + 1 }),
      ).toMatchObject({ signatures: [{ label: 'greet $1' }], activeParameter: 0 });
      expect(
        await hoverAt({ line: 0, character: argumentContent.indexOf('code=') + 1 }),
      ).toMatchObject({ contents: { value: expect.stringContaining("[code | 'noop']") } });
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('コード引数の色分けを要求する場合', () => {
    test('コードの色分けを返し、許可値と通常文字列へ編集した場合は解除する', async () => {
      const { caller: uri, client, initialized, semanticTokens } = await openEmbeddedProject();

      expect(initialized.capabilities.semanticTokensProvider).toMatchObject({
        full: true,
        legend: { tokenTypes: expect.arrayContaining(['function', 'variable', 'keyword']) },
      });
      await client.documents.open(uri, "run_code code='gr'\n");
      await client.documents.edit(uri, { content: "run_code code='greet value'\n" });
      const colors = await semanticTokens();

      expect(colors?.data.length).toBeGreaterThan(0);
      await client.documents.edit(uri, { content: 'run_code code=noop\n' });

      expect(await semanticTokens()).toEqual(EmptySemanticTokens);
      await client.documents.edit(uri, { content: "print 'greet'\n" });

      expect(await semanticTokens()).toEqual(EmptySemanticTokens);
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('コード引数内だけの関数を参照する場合', () => {
    test('内部の定義までの位置を返し、外側の補完へ漏らさない', async () => {
      const { caller: uri, client, definitionAt, semanticTokens } = await openEmbeddedProject();

      await client.documents.open(uri, "print 'greet'\n");
      expect(await semanticTokens()).toEqual(EmptySemanticTokens);

      const localContent = "run_code code='inner() { : }; inner'\ninner\n";
      await client.documents.edit(uri, { content: localContent });
      const innerPosition = { line: 0, character: localContent.lastIndexOf("inner'") + 2 };
      const completions = await client.documents.completions(uri, innerPosition.character);
      const localItem = CompletionFixture.atLabel(completions, 'inner');

      if (!localItem) {
        throw new Error('inner completion required');
      }

      const resolved = await LspTimeout.request(
        client.connection.sendRequest(CompletionResolveRequest.type, localItem),
      );

      expect(resolved.detail).not.toContain('#code:');
      expect(await definitionAt(innerPosition)).toMatchObject({
        uri,
        range: { start: { line: 0, character: localContent.indexOf('inner') } },
      });
      const outside = await LspTimeout.request(
        client.connection.sendRequest(CompletionRequest.type, {
          textDocument: { uri },
          position: { line: 1, character: 'inner'.length },
        }),
      );

      expect(CompletionFixture.items(outside)).not.toContainEqual(
        expect.objectContaining({ label: 'inner' }),
      );
    });
  });
});
