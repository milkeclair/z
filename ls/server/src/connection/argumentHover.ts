import { MarkupKind } from 'vscode-languageserver/node';
import type { FunctionSnapshot } from '../refreshFunctions/main';
import { activeArgument, argumentAt, calledFunction, ownerFunction } from './ast/context';
import type { Cursor } from './ast/cursor';
import { parameterArgument } from './ast/parameter';
import { argumentMarkdown } from './functionDoc';

export function zArgumentHover(snapshot: FunctionSnapshot, cursor: Cursor) {
  const target = calledFunction(snapshot, cursor);
  const active = target && argumentAt(cursor) && activeArgument(target, cursor);

  if (target && active) {
    return {
      contents: {
        kind: MarkupKind.Markdown,
        value: argumentMarkdown(target.name, active.argument),
      },
    };
  }

  const owner = ownerFunction(snapshot, cursor);
  const argument =
    owner &&
    parameterArgument({ definition: owner.definition, parameters: owner.info.args, cursor });

  return owner && argument
    ? {
        contents: {
          kind: MarkupKind.Markdown,
          value: argumentMarkdown(owner.name, argument),
        },
      }
    : null;
}
