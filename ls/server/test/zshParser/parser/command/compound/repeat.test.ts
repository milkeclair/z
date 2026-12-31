import { describe, expect, test } from 'vitest';
import { listItem } from '../../../../support/listItem';
import { parseSource } from '../../../../support/parseSource';
import { printBody } from '../../../../support/printBody';

describe('Parser.parse', () => {
  describe('repeatの回数がない場合', () => {
    test('repeatの回数不足を診断する', () => {
      const source = 'repeat ; do :; done';

      const semicolon = source.indexOf(';');

      const result = parseSource(source, 'test.zsh');
      expect(result.diagnostics).toEqual([
        expect.objectContaining({
          kind: 'unexpectedToken',
          message: 'Expected repeat count',
          range: {
            start: { offset: semicolon, line: 0, character: semicolon },
            end: { offset: semicolon + 1, line: 0, character: semicolon + 1 },
          },
        }),
      ]);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind: 'repeatCommand',
        count: null,
        body: { items: [expect.any(Object)] },
        outerSyntax: { keywords: { close: { start: { offset: source.indexOf('done') } } } },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('repeatが閉じていない場合', () => {
    test('repeatのdo形式が未終端なら構文診断を返す', () => {
      expect(parseSource('repeat 3 do print x', 'test.zsh').diagnostics).toMatchObject([
        { kind: 'missingCompoundEnd' },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('repeatの本体を読む場合', () => {
    test('do形式のrepeat本体を構造として保持する', () => {
      const source = 'repeat 3 do print ok; done';
      const kind = 'repeatCommand';

      const result = parseSource(source, 'test.zsh');

      expect(result.diagnostics).toEqual([]);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind,
        count: { raw: '3' },
        outerSyntax: { keywords: { close: { start: { offset: source.indexOf('done') } } } },
        body: printBody('ok'),
      });
    });

    test('単一コマンドのrepeat本体を構造として保持する', () => {
      const source = 'repeat 3 print ok';
      const kind = 'repeatCommand';

      const result = parseSource(source, 'test.zsh');

      expect(result.diagnostics).toEqual([]);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind,
        count: { raw: '3' },
        outerSyntax: { keywords: { close: null } },
        body: printBody('ok'),
      });
    });

    test('グループ形式のrepeat本体を構造として保持する', () => {
      const source = 'repeat 3 { print ok }';
      const kind = 'repeatCommand';

      const result = parseSource(source, 'test.zsh');

      expect(result.diagnostics).toEqual([]);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind,
        count: { raw: '3' },
        outerSyntax: { keywords: { close: null } },
        body: {
          kind: 'list',
          items: [
            {
              sublist: {
                first: { first: { kind: 'groupCommand', body: printBody('ok') } },
              },
            },
          ],
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('短縮形のrepeatを読む場合', () => {
    test('短縮repeatの回数・always句・後置redirectで再帰的な解析を維持する', () => {
      const source = 'repeat $(print 2) { print x } always { print cleanup } >$(print out)';
      const result = parseSource(source, 'test.zsh');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);

      if (command.kind !== 'repeatCommand') {
        throw new Error('repeat command required');
      }

      expect(command.count).toMatchObject({
        raw: '$(print 2)',
        parts: [{ kind: 'commandSubstitution', raw: '$(print 2)', body: printBody('2') }],
      });
      expect(command.body.items).toHaveLength(1);
      expect(listItem(command.body.items[0]).command).toMatchObject({
        kind: 'groupCommand',
        body: printBody('x'),
        always: { body: { kind: 'groupCommand', body: printBody('cleanup') } },
      });
      expect(command.outerSyntax.postBodyRedirects).toMatchObject([
        {
          operator: '>',
          target: {
            raw: '$(print out)',
            parts: [
              {
                kind: 'commandSubstitution',
                body: printBody('out'),
              },
            ],
          },
        },
      ]);
    });
  });
});
