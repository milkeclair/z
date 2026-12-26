import type {
  ClassAttribute,
  ClassDefinition,
  ClassInstance,
  ClassMethod,
} from '../zshHydrator/contracts';

export type ClassCommandTarget = {
  readonly definition: ClassDefinition;
  // selfは所有クラスを確定できても、呼び出すインスタンスは実行時に決まる。
  readonly instance: ClassInstance | null;
  readonly member: ClassMethod | ClassAttribute;
  readonly operation: 'method' | 'get' | 'set';
};

function attributeOperation(name: string) {
  if (name.endsWith('.get')) {
    return 'get';
  }

  if (name.endsWith('.set')) {
    return 'set';
  }

  return null;
}

export function memberTarget({
  definition,
  name,
  instance,
}: {
  readonly definition: ClassDefinition;
  readonly name: string;
  readonly instance: ClassInstance | null;
}): ClassCommandTarget | null {
  const method = definition.members.methods.find((candidate) => candidate.name === name);

  if (method) {
    return { definition, instance, member: method, operation: 'method' };
  }

  const operation = attributeOperation(name);

  if (!operation) {
    return null;
  }

  const attributeName = name.slice(0, -operation.length - 1);
  const attribute = definition.members.attributes.find(
    (candidate) => candidate.name === attributeName,
  );

  return attribute ? { definition, instance, member: attribute, operation } : null;
}
