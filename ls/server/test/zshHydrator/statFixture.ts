import fs from 'node:fs';
import { vi } from 'vitest';

/** 指定パスのstatだけを権限エラーにし、それ以外は実際のI/Oへ渡す。 */
export function denyStat(file: string, error: Error): void {
  const original = fs.statSync;
  vi.spyOn(fs, 'statSync').mockImplementation((...args) => {
    if (args[0] === file) {
      throw error;
    }

    return original(...args);
  });
}
