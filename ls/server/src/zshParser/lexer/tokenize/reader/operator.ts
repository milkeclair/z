import { arithmeticOpeningEnd } from '../../../../zshGrammar/continuation/arithmeticOpeningEnd';
import type { Token } from '../../../token';
import type { Cursor, ReadResult } from '../../cursor';
import { type OperatorDefinition, readOperatorPrefix } from '../../operator';
import { expansionOpening } from '../context/opening';
import type { LexicalPosition } from '../context/position';
import type { LexicalContext } from '../context/scope';

function operatorAt(
  cursor: Pick<Cursor, 'text' | 'position'>,
  { kind, previous }: Pick<LexicalContext, 'kind' | 'previous'>,
): OperatorDefinition | null {
  const found = readOperatorPrefix(cursor.text, cursor.position.offset);

  if (found?.kind === 'arithmeticEnd' && kind !== 'arithmetic') {
    return { value: ')', kind: 'rightParen' };
  }

  if (
    found?.kind === 'leftParen' &&
    expansionOpening(previous, cursor.position.offset) === 'dollar'
  ) {
    const start = cursor.position.offset;
    const end = arithmeticOpeningEnd(cursor.text, start);

    if (end !== null) {
      return { value: cursor.text.slice(start, end), kind: 'arithmeticStart' };
    }
  }

  if (found?.kind === 'arithmeticStart') {
    const arithmetic = kind === 'arithmetic' || kind === 'math';
    const opening = expansionOpening(previous, cursor.position.offset);

    if (opening === 'process' || (arithmetic && opening !== 'dollar')) {
      return { value: '(', kind: 'leftParen' };
    }
  }

  return found;
}

export function readOperator(
  { cursor, context }: LexicalPosition,
  sourceFile: string,
): ReadResult<Token> | null {
  const operator = operatorAt(cursor, context);

  if (!operator) {
    return null;
  }

  const start = cursor.position;
  const result = cursor.read(operator.value.length);

  return {
    value: {
      kind: 'operator',
      value: result.value,
      sourceFile,
      range: { start, end: result.cursor.position },
      operatorKind: operator.kind,
    },
    cursor: result.cursor,
  };
}
