import type { AssignNode, VariableValueNode, WordNode } from '../../../ast';
import { rangeWithinText } from '../../../source/rangeWithinText';
import { readAssignmentSyntax } from '../../word/assignmentPrefix';
import { sliceWord } from '../../word/slice';
import { variableNameNode } from '../../word/variableName';

export function assignmentFromWord(word: WordNode): AssignNode | null {
  const parts = readAssignmentSyntax(word.raw);

  if (!parts) {
    return null;
  } else {
    const name = variableNameNode({
      value: word.raw.slice(parts.target.name.start, parts.target.name.end),
      range: rangeWithinText({ range: word.range, text: word.raw }, parts.target.name),
    });
    const subscript = parts.target.subscript
      ? sliceWord({ word, ...parts.target.subscript })
      : null;
    const value = assignmentValue({ word, ...parts.value });

    return {
      kind: 'assign',
      range: word.range,
      target: { name, subscript },
      operator: parts.operator,
      value,
    };
  }
}

function assignmentValue({
  word,
  start,
  end,
}: {
  readonly word: WordNode;
  readonly start: number;
  readonly end: number;
}): VariableValueNode {
  const value = sliceWord({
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
