import { readVariableName } from '../../zshGrammar/variableName';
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

  const direct = argumentByName(parameters, parameterName(reference.raw));

  if (direct) {
    return direct;
  }

  const name =
    reference.raw[1] === '{' && reference.raw.endsWith('}') ? reference.raw.slice(2, -1) : '';

  return readVariableName(name) === name.length ? alias(name) : null;
}
