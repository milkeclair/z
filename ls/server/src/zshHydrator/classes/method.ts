import type { CommentNode, SimpleCommandNode, WordNode } from '../../zshParser/ast';
import type { SourcePosition } from '../../zshParser/source/location';
import type { HydrationOptions } from '../directive';
import { parseFunctionDocumentation } from '../documentation';
import type { ClassMethodAccess } from './types';

function methodArguments(command: SimpleCommandNode): { readonly body: WordNode | null } | null {
  return command.syntax.arguments.length <= 2
    ? { body: command.syntax.arguments[1] ?? null }
    : null;
}

/** メソッドの先行コメントにも、通常の関数と同じ文書の節を適用する。 */
function methodReceivers(
  comments: readonly CommentNode[],
  source: string,
  options: HydrationOptions,
) {
  function startsLine({ offset, character }: SourcePosition): boolean {
    return source.slice(offset - character, offset).trim() === '';
  }

  const byLine = new Map(
    comments
      .filter((comment) => startsLine(comment.range.start))
      .map((comment) => [comment.range.start.line, comment] as const),
  );

  return (command: SimpleCommandNode, className: string): ClassMethodAccess => {
    const start = command.range.start;

    if (!startsLine(start)) {
      return 'write';
    }

    const leading = [];

    while (leading.length < start.line) {
      const comment = byLine.get(start.line - leading.length - 1);

      if (!comment) {
        break;
      }

      leading.push(comment);
    }

    if (leading.length === 0) {
      return 'write';
    }

    const { documentation } = parseFunctionDocumentation({
      comments: leading.toReversed(),
      source,
      options,
    });
    const receiver = documentation.parameters.findLast(
      ({ parameter }) =>
        parameter.kind === 'named' &&
        parameter.name === 'self' &&
        parameter.annotation.classReference?.className === className,
    );

    return receiver?.parameter.annotation.classReference?.access === 'read' ? 'read' : 'write';
  };
}

export const Method = { arguments: methodArguments, receivers: methodReceivers };
