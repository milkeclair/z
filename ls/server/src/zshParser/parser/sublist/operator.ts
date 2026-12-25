import type { LogicalOperatorNode } from '../../ast';
import type { Token } from '../../lexer';

export function logicalOperator(token: Token): LogicalOperatorNode | null {
  if (token.kind !== 'operator') {
    return null;
  }

  const type = token.operatorKind;

  if (type === 'andIf' || type === 'orIf') {
    return { kind: 'logicalOperator', range: token.range, type };
  } else {
    return null;
  }
}
