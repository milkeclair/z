import { describe, expect, test } from 'vitest';
import { readSettings } from '../../src/server/settings';

describe('readSettings', () => {
  describe('初期化または取得した設定を読む場合', () => {
    test('外部設定をサーバーが使う値に変換する', () => {
      expect(
        readSettings({ zPath: '/project', completion: { showPrivateFunctions: true } }),
      ).toEqual({ zPath: '/project', shouldShowPrivateFunctions: true });
    });

    test('不正な型には既定値を適用する', () => {
      expect(readSettings({ zPath: 123, completion: { showPrivateFunctions: 'true' } })).toEqual({
        zPath: '~/.z',
        shouldShowPrivateFunctions: false,
      });
      expect(readSettings(null)).toEqual({ zPath: '~/.z', shouldShowPrivateFunctions: false });
      expect(readSettings([])).toEqual({ zPath: '~/.z', shouldShowPrivateFunctions: false });
    });
  });

  describe('従来方式の設定通知を読む場合', () => {
    test('z-lsセクションを取り出し、他の設定の値を混ぜない', () => {
      expect(
        readSettings(
          {
            zPath: '/unused',
            'z-ls': { zPath: '/project', completion: { showPrivateFunctions: false } },
          },
          'notification',
        ),
      ).toEqual({ zPath: '/project', shouldShowPrivateFunctions: false });
      expect(readSettings({ zPath: '/unused' }, 'notification')).toEqual({
        zPath: '~/.z',
        shouldShowPrivateFunctions: false,
      });
    });
  });
});
