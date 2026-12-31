import { afterEach, describe, expect, test, vi } from 'vitest';
import { startPeriodicRescan } from '../../src/server/periodicRescan';

const RESCAN_PERIOD_MS = 60_000;

afterEach(() => {
  vi.useRealTimers();
});

function failScan(error: Error) {
  return () => {
    throw error;
  };
}

describe('startPeriodicRescan', () => {
  describe('定期走査を継続する場合', () => {
    test('最初の走査を60秒後に行い、その後も60秒間隔で繰り返す', () => {
      vi.useFakeTimers();
      const refresh = vi.fn();
      const report = vi.fn();
      const stop = startPeriodicRescan(refresh, report);
      vi.advanceTimersByTime(RESCAN_PERIOD_MS - 1);

      expect(refresh).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);

      expect(refresh).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(RESCAN_PERIOD_MS * 2);

      expect(refresh).toHaveBeenCalledTimes(1 + 2);
      expect(report).not.toHaveBeenCalled();
      stop();

      expect(vi.getTimerCount()).toBe(0);
    });

    test('走査エラーを通知し、次の周期でも再び走査する', () => {
      vi.useFakeTimers();
      const error = new Error('temporary disk failure');
      const refresh = vi.fn().mockImplementationOnce(failScan(error));
      const report = vi.fn();
      const stop = startPeriodicRescan(refresh, report);
      vi.advanceTimersByTime(RESCAN_PERIOD_MS);

      expect(report).toHaveBeenCalledExactlyOnceWith(error);
      vi.advanceTimersByTime(RESCAN_PERIOD_MS);

      expect(refresh).toHaveBeenCalledTimes(2);
      expect(report).toHaveBeenCalledTimes(1);
      stop();
    });
  });
});

describe('startPeriodicRescan', () => {
  describe('定期走査を停止する場合', () => {
    test('初回前に停止した場合は走査せず、タイマーを解除する', () => {
      vi.useFakeTimers();
      const refresh = vi.fn();
      const stop = startPeriodicRescan(refresh, vi.fn());
      vi.advanceTimersByTime(RESCAN_PERIOD_MS - 1);
      stop();
      vi.advanceTimersByTime(RESCAN_PERIOD_MS * 2);

      expect(refresh).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    });

    test('停止操作を繰り返しても、別接続の定期走査は続ける', () => {
      vi.useFakeTimers();
      const first = vi.fn();
      const second = vi.fn();
      const stopFirst = startPeriodicRescan(first, vi.fn());
      const stopSecond = startPeriodicRescan(second, vi.fn());
      vi.advanceTimersByTime(RESCAN_PERIOD_MS);
      stopFirst();
      stopFirst();
      vi.advanceTimersByTime(RESCAN_PERIOD_MS);

      expect(first).toHaveBeenCalledTimes(1);
      expect(second).toHaveBeenCalledTimes(2);
      expect(vi.getTimerCount()).toBe(1);
      stopSecond();

      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
