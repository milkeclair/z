import { describe, expect, test } from 'vitest';
import type { PendingAnalysis } from '../../src/server/pendingAnalysis';
import { analysisDelay, queueAnalysis } from '../../src/server/pendingAnalysis';

describe('queueAnalysis', () => {
  describe('連続する変更を保留する場合', () => {
    test('bufferのみの変更を保持し、パスの重複をまとめ、過去状態を変更しない', () => {
      const first = queueAnalysis(null, {
        scope: { kind: 'incremental', changedPaths: [] },
        now: 0,
      });
      const changed = queueAnalysis(first, {
        scope: { kind: 'incremental', changedPaths: ['a.zsh', 'b.zsh', 'a.zsh'] },
        now: 20,
      });
      const next = queueAnalysis(changed, {
        scope: { kind: 'incremental', changedPaths: ['b.zsh', 'c.zsh'] },
        now: 40,
      });

      expect(first).toEqual({ since: 0, scope: { kind: 'incremental', changedPaths: [] } });
      expect(changed).toEqual({
        since: 0,
        scope: { kind: 'incremental', changedPaths: ['a.zsh', 'b.zsh'] },
      });
      expect(next).toEqual({
        since: 0,
        scope: { kind: 'incremental', changedPaths: ['a.zsh', 'b.zsh', 'c.zsh'] },
      });
    });

    test('全同期要求は後続のパス変更やbuffer変更に対して保持する', () => {
      const first = queueAnalysis(null, {
        scope: { kind: 'incremental', changedPaths: ['a.zsh'] },
        now: 0,
      });
      const full = queueAnalysis(first, { scope: { kind: 'full' }, now: 20 });

      expect(full).toEqual({ since: 0, scope: { kind: 'full' } });
      expect(
        queueAnalysis(full, { scope: { kind: 'incremental', changedPaths: [] }, now: 40 }),
      ).toEqual(full);
      expect(
        queueAnalysis(full, { scope: { kind: 'incremental', changedPaths: ['b.zsh'] }, now: 50 }),
      ).toEqual(full);
      expect(queueAnalysis(null, { scope: { kind: 'full' }, now: 60 })).toEqual({
        since: 60,
        scope: { kind: 'full' },
      });
    });

    test('flush後の新しい変更では待機の開始時刻を取り直す', () => {
      const next = queueAnalysis(null, {
        scope: { kind: 'incremental', changedPaths: [] },
        now: 1000,
      });

      expect(next).toEqual({
        since: 1000,
        scope: { kind: 'incremental', changedPaths: [] },
      });
    });
  });
});

const DEBOUNCE_MS = 50;
const MAX_WAIT_MS = 200;

describe('analysisDelay', () => {
  describe('初回の保留開始から待機時間を求める場合', () => {
    test('変更直後は50ms待機する', () => {
      const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
      expect(analysisDelay(pending, pending.since)).toBe(DEBOUNCE_MS);
    });

    test('100ms経過時は50ms待機する', () => {
      const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
      const elapsed = MAX_WAIT_MS / 2;

      expect(analysisDelay(pending, pending.since + elapsed)).toBe(DEBOUNCE_MS);
    });

    test('170ms経過時は残り30ms待機する', () => {
      const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
      const remaining = 30;

      expect(analysisDelay(pending, pending.since + MAX_WAIT_MS - remaining)).toBe(remaining);
    });

    test('199ms経過時は残り1ms待機する', () => {
      const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
      expect(analysisDelay(pending, pending.since + MAX_WAIT_MS - 1)).toBe(1);
    });

    test('200ms到達時は待機しない', () => {
      const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
      expect(analysisDelay(pending, pending.since + MAX_WAIT_MS)).toBe(0);
    });

    test('200ms超過時は待機しない', () => {
      const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
      expect(analysisDelay(pending, pending.since + MAX_WAIT_MS + DEBOUNCE_MS)).toBe(0);
    });

    test('新たな保留開始時刻から最大待機時間を計算する', () => {
      const pending: PendingAnalysis = {
        since: 1000,
        scope: { kind: 'incremental', changedPaths: [] },
      };
      const remaining = 10;

      expect(analysisDelay(pending, pending.since)).toBe(DEBOUNCE_MS);
      expect(analysisDelay(pending, pending.since + MAX_WAIT_MS - remaining)).toBe(remaining);
    });
  });
});
