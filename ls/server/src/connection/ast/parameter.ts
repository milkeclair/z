import { readVariableName } from '../../zshGrammar/variableName';
import type { FunctionParameter } from '../../zshHydrator';
import type { FunctionDefinitionNode } from '../../zshParser/ast';
import { argumentByName } from './argumentByName';
import type { Cursor } from './cursor';
import { containsCursor } from './cursorRange';
import { findAliasArgument } from './parameterAlias';
import { parameterName } from './parameterReference';

type ParameterRequest = {
  readonly definition: FunctionDefinitionNode;
  readonly parameters: readonly FunctionParameter[];
  readonly cursor: Pick<Cursor, 'path' | 'offset'>;
};

export function parameterArgument({
  definition,
  parameters,
  cursor,
}: ParameterRequest): FunctionParameter | null {
  function alias(name: string): FunctionParameter | null {
    return findAliasArgument({
      body: definition.syntax.body,
      parameters,
      path: cursor.path,
      offset: cursor.offset,
      name,
    });
  }

  for (const node of cursor.path.toReversed()) {
    if (!containsCursor(node.range, cursor.offset)) {
      continue;
    }

    if (node.kind === 'parameterExpansion') {
      const direct = argumentByName(parameters, parameterName(node.raw));

      if (direct) {
        return direct;
      }

      const name = node.raw[1] === '{' && node.raw.endsWith('}') ? node.raw.slice(2, -1) : '';

      return readVariableName(name) === name.length ? alias(name) : null;
    }

    if (node.kind === 'variableReference') {
      return alias(node.name.value);
    }
  }

  return null;
}
