import { describe, expect, test } from 'vitest';
import { zCompletion } from '../../src/connection/completion';
import { zCompletionResolve } from '../../src/connection/completionResolve';
import { zDefinition } from '../../src/connection/definition';
import { zHover } from '../../src/connection/hover';
import { zSignatureHelp } from '../../src/connection/signatureHelp';
import { createProviderFixture } from './providerFixture';

const fixture = createProviderFixture();

describe('zHover', () => {
  describe('同名の定義や複数の定義名から選ぶ場合', () => {
    test('複数名の定義から選択した名前そのものへ移動する', () => {
      const { request } = fixture.prepare('# Multi\nfunction first sec¦ond { : }\n', '');

      const definition = zDefinition(request);

      expect(definition).toMatchObject({
        range: {
          start: { line: 1, character: 15 },
          end: { line: 1, character: 21 },
        },
      });
    });

    test('同一ファイルの直前の再定義を優先する', () => {
      const { request, document } = fixture.prepare('# Local\ngreet() { : }\ngr¦eet\n');

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('Local') },
      });
      const definition = zDefinition(request);

      expect(definition?.uri).toBe(document.uri);
      const item = zCompletion(request)?.[0];

      if (!item) {
        throw new Error('local completion required');
      }

      expect(zCompletionResolve(item, { snapshot: request.snapshot }).documentation).toMatchObject({
        value: expect.stringContaining('Local'),
      });
    });
  });
});

describe('zHover', () => {
  describe('位置引数や可変長引数を参照する場合', () => {
    test('restのアスタリスクを表示し、引数がなければsignatureを返さない', () => {
      const { request } = fixture.prepare('helper x ¦', '# $*: all arguments\nhelper() { : }\n');

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({ signatures: [{ label: 'helper $*' }] });
      const { request: request2 } = fixture.prepare('helper ¦', 'helper() { : }');

      const signature2 = zSignatureHelp(request2);

      expect(signature2).toBeNull();
    });

    test('残りの引数自身の説明とコード型を表示する', () => {
      const { request } = fixture.prepare(
        'helper val¦ue',
        '# $@? [code]: 続きのコマンド\nhelper() { : }\n',
      );

      const hover = zHover(request);

      expect(hover).toMatchObject({ contents: { value: '`helper $@ [code]`\n\n続きのコマンド' } });
    });

    test('呼び出し引数の説明を返す', () => {
      const { request } = fixture.prepare('greet "hello ¦world"');

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('first') },
      });
    });
  });
});

describe('zHover', () => {
  describe('型アノテーションを表示する場合', () => {
    const codeDefinition =
      "# $behavior? [code | 'call_original']: commands to execute\nrun_code() { : }\n";

    test('関数hoverと補完説明へ型と許可値を残す', () => {
      const { request } = fixture.prepare('run_c¦ode', codeDefinition);

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining("$behavior? [code | 'call_original']:") },
      });
      const item = zCompletion(request)?.[0];

      if (!item) {
        throw new Error('completion required');
      }

      expect(zCompletionResolve(item, { snapshot: request.snapshot }).documentation).toMatchObject({
        value: expect.stringContaining("$behavior? [code | 'call_original']:"),
      });
    });

    test('引数hoverと署名にも同じ型と許可値を表示する', () => {
      const { request } = fixture.prepare('run_code behavior=call_ori¦ginal', codeDefinition);

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining("[code | 'call_original']") },
      });
      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        signatures: [
          {
            label: "run_code [behavior= [code | 'call_original']]",
            parameters: [{ label: "behavior= [code | 'call_original']" }],
          },
        ],
      });
    });

    test('位置引数と可変長引数のcode型も表示する', () => {
      const { request } = fixture.prepare(
        'run_c¦ode',
        "# $1 [code]: command\n# $@ [code | 'noop']: remaining commands\nrun_code() { : }\n",
      );

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('$1 [code]:') },
      });
      const hover2 = zHover(request);

      expect(hover2).toMatchObject({
        contents: { value: expect.stringContaining("$@ [code | 'noop']:") },
      });
    });
  });
});
