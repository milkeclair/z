import type { OptionNode, WordNode } from '../../ast';
import type { Token } from '../../lexer';

export function createOptionNodeFromToken(
  token: Pick<Token, 'range' | 'value'>,
  value: WordNode | null,
): OptionNode {
  return {
    kind: 'option',
    range: value ? { start: token.range.start, end: value.range.end } : token.range,
    name: token.value,
    value,
  };
}
