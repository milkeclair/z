import type { VariableNameNode } from '../../ast';
import type { SourceRange } from '../../source/location';

export function createVariableNameNode({
  value,
  range,
}: {
  readonly value: string;
  readonly range: SourceRange;
}): VariableNameNode {
  return {
    kind: 'variableName',
    range,
    value,
  };
}
