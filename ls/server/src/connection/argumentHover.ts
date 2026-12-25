import { MarkupKind } from 'vscode-languageserver/node';
import type { FunctionTargets } from '../refreshFunctions/target';
import { activeArgument, argumentAt } from './ast/callArgument';
import { callAt } from './ast/callAt';
import type { Cursor } from './ast/cursor';
import { calledFunction, ownerFunction } from './ast/functionContext';
import { lookupLocation } from './ast/lookupLocation';
import { parameterArgument } from './ast/parameter';
import { argumentMarkdown } from './functionDoc';

export function zArgumentHover(projectTargets: FunctionTargets, cursor: Cursor) {
  const command = callAt(cursor.syntax.path);
  const site = command ? { command, offset: cursor.offset } : null;
  const target =
    site &&
    argumentAt(site.command.syntax.arguments, site.offset) &&
    calledFunction({
      projectTargets,
      syntax: site.command.syntax,
      location: lookupLocation(cursor),
    });
  const active = target && site && activeArgument(target.info.args, site);

  if (target && active) {
    return {
      contents: {
        kind: MarkupKind.Markdown,
        value: argumentMarkdown(target.name, active.argument),
      },
    };
  }

  const owner = ownerFunction(projectTargets, cursor);
  const argument =
    owner &&
    parameterArgument({ body: owner.definition.syntax.body, parameters: owner.info.args, cursor });

  return owner && argument
    ? {
        contents: {
          kind: MarkupKind.Markdown,
          value: argumentMarkdown(owner.name, argument),
        },
      }
    : null;
}
