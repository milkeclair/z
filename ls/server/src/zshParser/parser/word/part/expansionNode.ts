import type {
  ArithmeticExpansionNode,
  CommandSubstitutionNode,
  ParameterExpansionNode,
} from '../../../ast';
import type { SourceRange } from '../../../source/location';

export type ExpansionNodeKind =
  'parameterExpansion' | 'commandSubstitution' | 'arithmeticExpansion';

type ExpansionNodeInput = {
  readonly kind: ExpansionNodeKind;
  readonly range: SourceRange;
  readonly raw: string;
};

export function createExpansionNode({
  kind,
  range,
  raw,
}: ExpansionNodeInput): ParameterExpansionNode | CommandSubstitutionNode | ArithmeticExpansionNode {
  return kind === 'commandSubstitution' ? { kind, range, raw, body: null } : { kind, range, raw };
}
