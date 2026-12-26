import { readParameterReference } from '../../zshGrammar/parameterReference';
import type { FunctionParameter } from '../../zshHydrator/contracts';
import type { FunctionDefinitionNode } from '../../zshParser/ast';
import { argumentByName } from './argumentByName';
import type { Cursor } from './cursor';
import { containsCursor } from './cursorRange';
import { findAliasArgument } from './parameterAlias';
import { parameterName } from './parameterReference';

type ParameterRequest = {
  readonly body: FunctionDefinitionNode['syntax']['body'];
  readonly parameters: readonly FunctionParameter[];
  readonly cursor: Pick<Cursor, 'syntax' | 'offset'>;
};

export function parameterArgument({
  body,
  parameters,
  cursor,
}: ParameterRequest): FunctionParameter | null {
  function alias(name: string): FunctionParameter | null {
    return findAliasArgument({
      body,
      parameters,
      path: cursor.syntax.path,
      offset: cursor.offset,
      name,
    });
  }

  const reference = cursor.syntax.path.findLast(
    (
      node,
    ): node is Extract<
      Cursor['syntax']['path'][number],
      { readonly kind: 'parameterExpansion' | 'variableReference' }
    > =>
      containsCursor(node.range, cursor.offset) &&
      (node.kind === 'parameterExpansion' || node.kind === 'variableReference'),
  );

  if (!reference) {
    return null;
  }

  if (reference.kind === 'variableReference') {
    return alias(reference.name.value);
  }

  const parameter = readParameterReference(reference.raw);

  if (parameter?.kind === 'named' && parameter.braced) {
    return alias(parameter.name);
  } else {
    return argumentByName(parameters, parameterName(parameter));
  }
}
