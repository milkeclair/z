import type { FunctionTarget, FunctionTargets } from '../refreshFunctions/target';
import type { FunctionParameter } from '../zshHydrator/contracts';
import { documentationOf } from '../zshHydrator/documentationOf';
import type { FunctionDefinitionNode } from '../zshParser/ast';

function sameLiterals(left: readonly string[] | null, right: readonly string[] | null): boolean {
  if (left === right) {
    return true;
  }

  if (left === null || right === null) {
    return false;
  }

  const literals = new Set(left);
  const otherLiterals = new Set(right);

  return (
    literals.size === otherLiterals.size &&
    literals.values().every((value) => otherLiterals.has(value))
  );
}

function sameParameter(left: FunctionParameter, right: FunctionParameter): boolean {
  if (
    left.kind !== right.kind ||
    left.optional !== right.optional ||
    left.annotation.classReference?.className !== right.annotation.classReference?.className ||
    left.annotation.classReference?.access !== right.annotation.classReference?.access ||
    !sameLiterals(left.annotation.code, right.annotation.code)
  ) {
    return false;
  }

  switch (left.kind) {
    case 'positional':
      return right.kind === left.kind && left.position === right.position;
    case 'named':
      return right.kind === left.kind && left.name === right.name;
    case 'rest':
      return right.kind === left.kind && left.name === right.name;
  }
}

function sameDefinition(left: FunctionDefinitionNode, right: FunctionDefinitionNode): boolean {
  if (left === right) {
    return true;
  }

  const parameters = documentationOf(left)?.parameters ?? [];
  const other = documentationOf(right)?.parameters ?? [];

  return (
    parameters.length === other.length &&
    parameters.every((parameter, position) => {
      const next = other[position];

      return next !== undefined && sameParameter(parameter.parameter, next.parameter);
    })
  );
}

/** 解決先の並びとURI、および宣言順の引数契約が呼び出し診断の再利用条件になる。 */
function sameTargets(left: readonly FunctionTarget[], right: readonly FunctionTarget[]): boolean {
  return (
    left.length === right.length &&
    left.every((target, index) => {
      const next = right[index];

      return Boolean(
        target &&
          next &&
          target.name === next.name &&
          target.location.uri === next.location.uri &&
          sameDefinition(target.definition, next.definition),
      );
    })
  );
}

// 定義のオフセットと説明文は現在のproviderのsnapshotに属し、診断には含めない。
// 関連する定義位置を診断に追加する場合は、その位置も比較に含める。
export function sameCallContracts(left: FunctionTargets, right: FunctionTargets): boolean {
  if (left === right) {
    return true;
  }

  if (left.size !== right.size) {
    return false;
  }

  return left.entries().every(([name, candidates]) => {
    const next = right.get(name);

    return next !== undefined && sameTargets(candidates, next);
  });
}
