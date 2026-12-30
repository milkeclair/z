import { namedKey } from '../../shellSemantics/namedKey';
import type { SimpleCommandNode, WordNode } from '../../zshParser/ast';

/** 属性名と必須のdefault引数を、元の単語の参照を保って読み取る。 */
export function attributeArguments(command: Pick<SimpleCommandNode, 'syntax'>): {
  readonly nameNode: WordNode;
  readonly defaultValue: WordNode;
} | null {
  if (command.syntax.arguments.length !== 2) {
    return null;
  }

  const index = command.syntax.arguments.findIndex((word) => namedKey(word) === 'default');

  if (index < 0) {
    return null;
  }

  const nameNode = command.syntax.arguments[1 - index];

  return namedKey(nameNode) === 'default'
    ? null
    : { nameNode, defaultValue: command.syntax.arguments[index] };
}
