import type { QuoteKind } from './index';

/** 引用のない部分を除き、異なる引用方法が混ざった単語を識別する。 */
export function mergeQuoteKinds(accumulated: QuoteKind, fragment: QuoteKind): QuoteKind {
  if (accumulated === 'none') {
    return fragment;
  } else if (fragment === 'none' || accumulated === fragment) {
    return accumulated;
  } else {
    return 'mixed';
  }
}
