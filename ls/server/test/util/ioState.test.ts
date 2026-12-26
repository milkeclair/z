import { describe, expect, test } from 'vitest';
import { createIoState } from '../../src/util/ioState';

describe('createIoState', () => {
  test('初期値を読み取れる', () => {
    const reference = createIoState(1);

    expect(reference.read()).toBe(1);
  });

  test('保持している値を置き換えられる', () => {
    const reference = createIoState(1);
    const replacement = 2;

    reference.replace(replacement);

    expect(reference.read()).toBe(replacement);
  });

  test('更新関数に直前の値を渡して保持する', () => {
    const reference = createIoState('初期値');

    reference.replace('更新前');
    reference.update((previous) => `${previous}の値`);

    expect(reference.read()).toBe('更新前の値');
  });
});
