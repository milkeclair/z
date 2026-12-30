import type { ClassFileHydration } from '../zshHydrator/contracts';

function classDeclarations(file: ClassFileHydration) {
  return [
    ...file.definitions.map((definition) => definition.source.declaration),
    ...file.instances.map((instance) => instance.source.declaration),
  ];
}

/** クラス宣言とインスタンスの束縛が同じノードを参照する間だけ、解決コンテキストを再利用する。 */
export function sameClassFiles(
  left: readonly ClassFileHydration[],
  right: readonly ClassFileHydration[],
): boolean {
  const previous = left.flatMap(classDeclarations);
  const next = right.flatMap(classDeclarations);

  return previous.length === next.length && previous.every((node, index) => node === next[index]);
}
