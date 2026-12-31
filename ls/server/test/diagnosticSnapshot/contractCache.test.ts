import { describe, expect, test, vi } from 'vitest';
import { zDefinition } from '../../src/connection/definition';
import { zHover } from '../../src/connection/hover';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import * as calls from '../../src/diagnostics/calls';
import { contractFixture } from '../support/contractFixture';

const { fixture, original, refreshDefinition, messages } = contractFixture();

describe('refreshDiagnosticSnapshot', () => {
  describe('関数本体のみを編集する場合', () => {
    test('本文編集で宣言位置が動いても未編集callerを再利用し、変更ファイルの使用状況は更新する', () => {
      const project = fixture.prepare('greet one\n', { definitions: original });
      const spy = vi.spyOn(calls, 'analyzeCalls');
      const next = refreshDefinition({ project, text: original.replace('print "$1" "$2"', ':') });

      expect(next.snapshot.targets).not.toBe(project.snapshot.targets);
      expect(next.snapshot.targets.get('second')?.[0].nameNode.range.start.offset).not.toBe(
        project.snapshot.targets.get('second')?.[0].nameNode.range.start.offset,
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(next.diagnostics.files.get(project.textDocument.uri)).toBe(
        project.diagnostics.files.get(project.textDocument.uri),
      );
      expect(next.diagnostics.files.get(project.textDocument.uri)?.resultId).toBe(
        project.diagnostics.files.get(project.textDocument.uri)?.resultId,
      );
      expect(next.diagnostics.targets).toBe(next.snapshot.targets);
      expect(next.diagnostics.files.get(project.definitionUri)?.source.file).toBe(
        next.snapshot.hydrator.files.get('definitions.zsh'),
      );
      expect(project.diagnostics.files.get(project.definitionUri)?.items).toEqual([]);
      expect(next.diagnostics.files.get(project.definitionUri)?.items).toMatchObject([
        {
          code: 'unused-argument',
          message: "Argument '$1' is never used.",
          range: { start: { line: 1, character: 2 }, end: { line: 1, character: 4 } },
        },
        {
          code: 'unused-argument',
          message: "Argument '$2' is never used.",
          range: { start: { line: 2, character: 2 }, end: { line: 2, character: 4 } },
        },
      ]);
      next.expectFresh();
    });
  });
});

describe('refreshDiagnosticSnapshot', () => {
  describe('説明文と定義位置を変更する場合', () => {
    test('説明文と位置の変更をhover/定義へ反映しながらcaller診断を再利用する', () => {
      const project = fixture.prepare('greet one\n', { definitions: original });
      const editedSource = original.replace(
        '# Original docs',
        '# Edited documentation\n# Additional explanation',
      );
      const next = refreshDefinition({ project, text: editedSource });

      expect(next.diagnostics.files.get(project.textDocument.uri)).toBe(
        project.diagnostics.files.get(project.textDocument.uri),
      );
      const documents = new Map([[project.textDocument.uri, project.textDocument]]);
      const params = {
        textDocument: { uri: project.textDocument.uri },
        position: { line: 0, character: 2 },
      };

      const hover = zHover({ params, documents, snapshot: next.snapshot });

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('Edited documentation') },
      });
      const definition = zDefinition({ params, documents, snapshot: next.snapshot });

      const definitionLine =
        editedSource.slice(0, editedSource.indexOf('greet()')).split('\n').length - 1;

      expect(definition).toMatchObject({
        uri: project.definitionUri,
        range: { start: { line: definitionLine, character: 0 } },
      });
      next.expectFresh();
    });
  });
});

describe('refreshDiagnosticSnapshot', () => {
  describe('シェルの宣言と実行環境が変わる場合', () => {
    test('alias/autoloadコンテキストの変化を再診断へ反映する', () => {
      const project = fixture.prepare('greet one\n', { definitions: original });
      const alias = refreshDefinition({ project, text: `alias greet='print value'\n${original}` });

      expect(alias.diagnostics.context).not.toBe(project.diagnostics.context);
      expect(alias.diagnostics.files.get(project.textDocument.uri)).not.toBe(
        project.diagnostics.files.get(project.textDocument.uri),
      );
      expect(messages(alias, project.textDocument.uri)).toEqual([]);
      alias.expectFresh();
      const unknown = fixture.prepare('cache_future_autoload\n', {
        definitions: 'greet() { : }\n',
      });
      const autoload = refreshDefinition({
        project: unknown,
        text: 'autoload -Uz cache_future_autoload\ngreet() { : }\n',
      });

      expect(messages(unknown, unknown.textDocument.uri)).toContain(
        'cache_future_autoload is not defined in the project or shell environment.',
      );
      expect(messages(autoload, unknown.textDocument.uri)).toEqual([]);
      autoload.expectFresh();
    });

    test('実行環境が変われば同一targetsでも再診断する', () => {
      const project = fixture.prepare('cache_unknown_command\n', { definitions: '' });
      const previous = project.diagnostics.files.get(project.textDocument.uri);

      expect(previous?.items).toMatchObject([{ code: 'undefined-command' }]);
      const next = refreshDiagnosticSnapshot({
        snapshot: project.snapshot,
        environment: { kind: 'unavailable', reason: 'timeout' },
        previous: project.diagnostics,
      });

      expect(next.files.get(project.textDocument.uri)).not.toBe(previous);
      expect(next.files.get(project.textDocument.uri)?.items).toEqual([]);
    });
  });
});

describe('refreshDiagnosticSnapshot', () => {
  describe('連続編集で古い契約が残らない場合', () => {
    test('引数仕様を変えて元に戻してもfresh結果と一致し、過去targetsを保持しない', () => {
      const project = fixture.prepare('greet one\n', { definitions: original });
      const changed = refreshDefinition({
        project,
        text: original.replace('$2: second', '$2?: second'),
      });
      const restored = refreshDefinition({
        project,
        text: original,
        previous: changed,
        version: 2,
      });

      expect(messages(restored, project.textDocument.uri)).toEqual(
        messages(project, project.textDocument.uri),
      );
      expect(restored.diagnostics.targets).toBe(restored.snapshot.targets);
      expect(restored.diagnostics.targets).not.toBe(project.snapshot.targets);
      changed.expectFresh();
      restored.expectFresh();
    });
  });
});
