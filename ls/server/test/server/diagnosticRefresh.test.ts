import { afterEach, describe, expect, test, vi } from 'vitest';
import { scheduleDiagnosticsRefresh } from '../../src/server/diagnosticRefresh';

afterEach(() => {
  vi.useRealTimers();
});

describe('scheduleDiagnosticsRefresh', () => {
  describe('クライアントへの診断再取得通知', () => {
    test('連続する解析の完了から500ms間隔を空け、最後の通知だけを送信する', async () => {
      vi.useFakeTimers();
      const notify = vi.fn().mockResolvedValue(undefined);
      const onDispatch = vi.fn();
      const warn = vi.fn();
      const firstTimer = scheduleDiagnosticsRefresh({
        previousTimer: undefined,
        notify,
        onDispatch,
        warn,
      });
      await vi.advanceTimersByTimeAsync(400);
      scheduleDiagnosticsRefresh({ previousTimer: firstTimer, notify, onDispatch, warn });
      await vi.advanceTimersByTimeAsync(499);

      expect(notify).not.toHaveBeenCalled();
      expect(onDispatch).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);

      expect(notify).toHaveBeenCalledTimes(1);
      expect(onDispatch).toHaveBeenCalledTimes(1);
      expect(warn).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    });

    test('shutdown時に待機中の通知のタイマーを解除できる', async () => {
      vi.useFakeTimers();
      const notify = vi.fn().mockResolvedValue(undefined);
      const onDispatch = vi.fn();
      const warn = vi.fn();
      const timer = scheduleDiagnosticsRefresh({
        previousTimer: undefined,
        notify,
        onDispatch,
        warn,
      });
      clearTimeout(timer);
      await vi.advanceTimersByTimeAsync(500);

      expect(vi.getTimerCount()).toBe(0);
      expect(notify).not.toHaveBeenCalled();
      expect(onDispatch).not.toHaveBeenCalled();
    });

    test('通知失敗時に警告を送り、次の解析完了で通知を再試行できる', async () => {
      vi.useFakeTimers();
      const notify = vi
        .fn()
        .mockRejectedValueOnce(new Error('refresh failed'))
        .mockResolvedValue(undefined);
      const onDispatch = vi.fn();
      const warn = vi.fn();

      scheduleDiagnosticsRefresh({ previousTimer: undefined, notify, onDispatch, warn });
      await vi.advanceTimersByTimeAsync(500);

      expect(onDispatch).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        'Diagnostic refresh failed: Error: refresh failed',
      );

      scheduleDiagnosticsRefresh({ previousTimer: undefined, notify, onDispatch, warn });
      await vi.advanceTimersByTimeAsync(500);

      expect(notify).toHaveBeenCalledTimes(2);
      expect(onDispatch).toHaveBeenCalledTimes(2);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
