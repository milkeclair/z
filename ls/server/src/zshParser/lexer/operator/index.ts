import type { OperatorKind } from '../../token';

export type OperatorDefinition = {
  readonly value: string;
  readonly kind: OperatorKind;
};

const Operators: readonly OperatorDefinition[] = [
  { value: '&>>', kind: 'redirect' },
  { value: '<<<', kind: 'redirect' },
  { value: '<<-', kind: 'redirect' },
  { value: '&&', kind: 'andIf' },
  { value: '||', kind: 'orIf' },
  { value: '|&', kind: 'pipeErr' },
  { value: '&|', kind: 'backgroundPipe' },
  { value: '&!', kind: 'backgroundBang' },
  { value: ';;', kind: 'doubleSemicolon' },
  { value: ';&', kind: 'caseFallthrough' },
  { value: ';|', kind: 'caseContinue' },
  { value: '[[', kind: 'conditionStart' },
  { value: ']]', kind: 'conditionEnd' },
  { value: '((', kind: 'arithmeticStart' },
  { value: '))', kind: 'arithmeticEnd' },
  { value: '>>', kind: 'redirect' },
  { value: '<<', kind: 'redirect' },
  { value: '>|', kind: 'redirect' },
  { value: '<>', kind: 'redirect' },
  { value: '<&', kind: 'redirect' },
  { value: '>&', kind: 'redirect' },
  { value: '&>', kind: 'redirect' },
  { value: '(', kind: 'leftParen' },
  { value: ')', kind: 'rightParen' },
  { value: '{', kind: 'leftBrace' },
  { value: '}', kind: 'rightBrace' },
  { value: ';', kind: 'semicolon' },
  { value: '|', kind: 'pipe' },
  { value: '&', kind: 'background' },
  { value: '<', kind: 'redirect' },
  { value: '>', kind: 'redirect' },
];

// 候補の優先順は定義表のまま保持し、先頭文字の異なる候補を走査しない。
const byOpening = Map.groupBy(Operators, (operator) => operator.value[0]);

export function readOperatorPrefix(text: string, offset: number): OperatorDefinition | null {
  const candidates = byOpening.get(text[offset]);

  return candidates?.find((operator) => text.startsWith(operator.value, offset)) ?? null;
}
