import { describe, expect, test } from 'vitest';
import type { PendingAnalysis } from '../../src/server/pendingAnalysis';
import { planAnalysis } from '../../src/server/pendingAnalysis';

const DEBOUNCE_MS = 50;
const MAX_WAIT_MS = 200;

describe('planAnalysis: 連続する変更を保留する場合', () => {
  test('bufferのみの変更を保持し、パスの重複をまとめ、過去状態を変更しない', () => {
    const first = planAnalysis(null, {
      scope: { kind: 'incremental', changedPaths: [] },
      now: 0,
    }).pending;
    const changed = planAnalysis(first, {
      scope: { kind: 'incremental', changedPaths: ['a.zsh', 'b.zsh', 'a.zsh'] },
      now: 20,
    }).pending;
    const next = planAnalysis(changed, {
      scope: { kind: 'incremental', changedPaths: ['b.zsh', 'c.zsh'] },
      now: 40,
    }).pending;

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
    const first = planAnalysis(null, {
      scope: { kind: 'incremental', changedPaths: ['a.zsh'] },
      now: 0,
    }).pending;
    const full = planAnalysis(first, { scope: { kind: 'full' }, now: 20 }).pending;

    expect(full).toEqual({ since: 0, scope: { kind: 'full' } });
    expect(
      planAnalysis(full, { scope: { kind: 'incremental', changedPaths: [] }, now: 40 }).pending,
    ).toEqual(full);
    expect(
      planAnalysis(full, {
        scope: { kind: 'incremental', changedPaths: ['b.zsh'] },
        now: 50,
      }).pending,
    ).toEqual(full);
    expect(planAnalysis(null, { scope: { kind: 'full' }, now: 60 }).pending).toEqual({
      since: 60,
      scope: { kind: 'full' },
    });
  });
});

describe('planAnalysis: 最大待機時間まで余裕がある場合', () => {
  test('変更直後は50ms待機する', () => {
    const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
    expect(planAnalysis(pending, { scope: pending.scope, now: pending.since }).delayMs).toBe(
      DEBOUNCE_MS,
    );
  });

  test('100ms経過時は50ms待機する', () => {
    const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
    const elapsed = MAX_WAIT_MS / 2;

    expect(
      planAnalysis(pending, { scope: pending.scope, now: pending.since + elapsed }).delayMs,
    ).toBe(DEBOUNCE_MS);
  });
});

describe('planAnalysis: 最大待機時間に近づいた場合', () => {
  test('170ms経過時は残り30ms待機する', () => {
    const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
    const remaining = 30;

    expect(
      planAnalysis(pending, {
        scope: pending.scope,
        now: pending.since + MAX_WAIT_MS - remaining,
      }).delayMs,
    ).toBe(remaining);
  });

  test('199ms経過時は残り1ms待機する', () => {
    const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
    expect(
      planAnalysis(pending, { scope: pending.scope, now: pending.since + MAX_WAIT_MS - 1 }).delayMs,
    ).toBe(1);
  });

  test('200ms到達時は待機しない', () => {
    const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
    expect(
      planAnalysis(pending, { scope: pending.scope, now: pending.since + MAX_WAIT_MS }).delayMs,
    ).toBe(0);
  });

  test('200ms超過時は待機しない', () => {
    const pending: PendingAnalysis = { since: 0, scope: { kind: 'full' } };
    expect(
      planAnalysis(pending, {
        scope: pending.scope,
        now: pending.since + MAX_WAIT_MS + DEBOUNCE_MS,
      }).delayMs,
    ).toBe(0);
  });
});

describe('planAnalysis: 新たな保留を開始した場合', () => {
  test('flush後の新しい変更では待機の開始時刻を取り直す', () => {
    const next = planAnalysis(null, {
      scope: { kind: 'incremental', changedPaths: [] },
      now: 1000,
    }).pending;

    expect(next).toEqual({
      since: 1000,
      scope: { kind: 'incremental', changedPaths: [] },
    });
  });

  test('新たな保留開始時刻から最大待機時間を計算する', () => {
    const pending: PendingAnalysis = {
      since: 1000,
      scope: { kind: 'incremental', changedPaths: [] },
    };
    const remaining = 10;

    expect(planAnalysis(pending, { scope: pending.scope, now: pending.since }).delayMs).toBe(
      DEBOUNCE_MS,
    );
    expect(
      planAnalysis(pending, {
        scope: pending.scope,
        now: pending.since + MAX_WAIT_MS - remaining,
      }).delayMs,
    ).toBe(remaining);
  });
});
