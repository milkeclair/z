import type { AssignNode, VariableValueNode, WordNode } from '../../../ast';
import { rangeWithinText } from '../../../source/rangeWithinText';
import { readAssignmentSyntax } from '../../word/assignmentPrefix';
import { createWordNodeFromWordSlice } from '../../word/slice';
import { createVariableNameNode } from '../../word/variableName';

export function createAssignNodeFromWord(word: WordNode): AssignNode | null {
  const parts = readAssignmentSyntax(word.raw);

  if (!parts) {
    return null;
  } else {
    const name = createVariableNameNode({
      value: word.raw.slice(parts.target.name.start, parts.target.name.end),
      range: rangeWithinText({ range: word.range, text: word.raw }, parts.target.name),
    });
    const subscript = parts.target.subscript
      ? createWordNodeFromWordSlice({ word, ...parts.target.subscript })
      : null;
    const value = createVariableValueNode({ word, ...parts.value });

    return {
      kind: 'assign',
      range: word.range,
      target: { name, subscript },
      operator: parts.operator,
      value,
    };
  }
}

function createVariableValueNode({
  word,
  start,
  end,
}: {
  readonly word: WordNode;
  readonly start: number;
  readonly end: number;
}): VariableValueNode {
  const value = createWordNodeFromWordSlice({
    word,
    start,
    end,
  });

  return {
    kind: 'variableValue',
    range: value.range,
    value,
  };
}
