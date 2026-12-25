import type { WordNode } from '../../ast';
import type { Token } from '../../lexer';
import { createWordParts } from './part';
import type { WordContext } from './part/types';

export type { AssignmentSyntax } from './assignmentPrefix';
export { isAssignmentPrefix, readAssignmentSyntax } from './assignmentPrefix';
export { createWordNodeFromWordSlice } from './slice';
export { createVariableNameNode, isVariableName } from './variableName';

export function createWordNode(token: Token, context: WordContext = {}): WordNode {
  const quoteKind = token.kind === 'word' ? token.quoteKind : 'none';

  return {
    kind: 'word',
    range: token.range,
    raw: token.value,
    quoted: quoteKind !== 'none',
    quoteKind,
    parts: createWordParts({ source: { text: token.value, range: token.range }, context }),
  };
}
