import type { SourcePosition } from './location';

/** 後方の位置を選び、同じoffsetでは先に得た位置を保持する。 */
export function laterPosition(first: SourcePosition, next: SourcePosition): SourcePosition {
  return next.offset > first.offset ? next : first;
}
