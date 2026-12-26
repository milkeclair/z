/** 実際のASTオブジェクトの所有・共有関係から、変換対象の全ノードを独立に確認する。 */
export function graphSummary(root: object) {
  const pending: object[] = [root];
  const visited = new Set<object>();
  const summary = { count: 0, transformed: 0 };

  for (const value of pending) {
    if (visited.has(value)) {
      continue;
    }

    visited.add(value);

    if ('kind' in value && 'range' in value) {
      summary.count += 1;
      summary.transformed += 'transformed' in value ? 1 : 0;
    }

    for (const child of Object.values(value)) {
      if (typeof child === 'object' && child !== null) {
        pending.push(child);
      }
    }
  }

  return summary;
}
