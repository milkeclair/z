import {
  type DocumentedArgument,
  documentedArguments,
} from '../functionResolution/documentedArguments';
import { literalWord } from '../shellSemantics/literalWord';
import type { ClassReferenceType, FunctionParameter } from '../zshHydrator/contracts';
import { documentationOf } from '../zshHydrator/documentationOf';
import type { FunctionDefinitionNode, SimpleCommandNode, WordNode } from '../zshParser/ast';
import { variableArgument } from './variableArgument';
import { variableName } from './variableName';

export function classArguments({
  command,
  definition,
  isUncertain,
}: {
  readonly command: Pick<SimpleCommandNode, 'syntax'>;
  readonly definition: FunctionDefinitionNode;
  readonly isUncertain: (word: WordNode) => boolean;
}) {
  const parameters = documentationOf(definition)?.parameters.map((doc) => doc.parameter) ?? [];

  if (!parameters.some((parameter) => parameter.annotation.classReference)) {
    return [];
  }

  const firstByParameter = new Map<
    FunctionParameter,
    DocumentedArgument & { readonly type: ClassReferenceType }
  >();

  for (const argument of documentedArguments({
    words: command.syntax.arguments,
    parameters,
    isUncertain,
  })) {
    const { parameter } = argument;

    if (parameter.annotation.classReference && !firstByParameter.has(parameter)) {
      firstByParameter.set(parameter, { ...argument, type: parameter.annotation.classReference });
    }
  }

  return parameters.flatMap((parameter) => {
    const argument = firstByParameter.get(parameter);

    if (!argument) {
      return [];
    }

    const { word, key, uncertain, type } = argument;
    const reference = variableArgument(word, key);

    // 引数数が不明な位置でも、単一の変数参照として読める値は契約を調べられる。
    if (uncertain && !reference) {
      return [];
    }

    const literal = literalWord(word)?.slice(key ? key.length + 1 : 0) ?? null;
    const ownerName = type.access === 'owner' ? variableName(literal) : null;

    return [{ type, word, literal, ownerName, binding: ownerName ?? reference }];
  });
}
