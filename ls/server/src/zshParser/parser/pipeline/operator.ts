import type { PipelineOperatorNode } from '../../ast';
import type { Token } from '../../lexer';

export function pipelineOperator(token: Token): PipelineOperatorNode | null {
  if (token.kind !== 'operator') {
    return null;
  }

  const type = token.operatorKind;

  if (type === 'pipe' || type === 'pipeErr') {
    return { kind: 'pipelineOperator', range: token.range, type };
  } else {
    return null;
  }
}
