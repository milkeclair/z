import { classMethodAt } from '../zshHydrator/classMethodAt';
import type { FunctionParameter } from '../zshHydrator/contracts';
import { documentationOf } from '../zshHydrator/documentationOf';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import { locate } from '../zshParser/astTraversal/query';
import { argumentAlias } from './argumentAlias';
import { positionalPattern } from './positionalPattern';

/** 関数自身のコメントから、引数または引数を受け取ったローカル変数の契約を取得する。 */
export function parameterAt({
  file,
  binding,
  offset,
}: {
  readonly file: Pick<ZshFileHydration, 'indexes'>;
  readonly binding: string;
  readonly offset: number;
}): FunctionParameter | null {
  const location = locate(file.indexes.query, offset);

  if (location?.kind !== 'syntax') {
    return null;
  }

  const definition = location.path.findLast((node) => node.kind === 'functionDefinition');

  if (!definition || classMethodAt({ classes: file.indexes.classes, scope: definition, offset })) {
    return null;
  }

  const parameters = documentationOf(definition)?.parameters.map((doc) => doc.parameter);

  if (!parameters?.some((parameter) => parameter.annotation.classReference)) {
    return null;
  }

  const alias = positionalPattern.test(binding)
    ? { source: binding, kind: 'positional' }
    : argumentAlias({
        lists: location.path.filter((node) => node.kind === 'list'),
        definition,
        name: binding,
        offset,
      });

  if (!alias) {
    return null;
  }

  return (
    parameters.find(
      (parameter) =>
        parameter.annotation.classReference &&
        (alias.kind === 'named'
          ? parameter.kind === 'named' && parameter.name === alias.source
          : parameter.kind === 'positional' && String(parameter.position) === alias.source),
    ) ?? null
  );
}
