/** 実際のASTオブジェクトの所有・共有関係から、変換対象の全ノードを独立に確認する。 */
export function graphNodes(root: object): readonly object[] {
  const pending: object[] = [root];
  const visited = new Set<object>();
  const nodes: object[] = [];

  for (const value of pending) {
    if (visited.has(value)) {
      continue;
    }

    visited.add(value);

    if ('kind' in value && 'range' in value) {
      nodes.push(value);
    }

    for (const child of Object.values(value)) {
      if (typeof child === 'object' && child !== null) {
        pending.push(child);
      }
    }
  }

  return nodes;
}
