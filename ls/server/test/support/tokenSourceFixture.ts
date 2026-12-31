import { expect } from 'vitest';
import { parseStateFixture } from './parseStateFixture';

/** 連続する原文では、論理索引と独立に得られる字句の物理座標が一致する。 */
export function tokenSourceFixture(text: string) {
  const { source } = parseStateFixture(text);

  expect(source.tokenText.text).toBe(text);
  expect(source.tokenText.ends).toEqual(source.tokens.map((token) => token.range.end.offset));

  return source;
}
