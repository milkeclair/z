import { calledFunction } from '../functionResolution/calledFunction';
import { markdownContent } from '../protocol/markdown';
import type { FunctionTargets } from '../refreshFunctions/target';
import type { FunctionParameter } from '../zshHydrator/contracts';
import { CallArgument } from './ast/callArgument';
import { callAt } from './ast/callAt';
import type { Cursor } from './ast/cursor';
import { functionAt } from './ast/functionContext';
import { lookupLocation } from './ast/lookupLocation';
import { parameterArgument } from './ast/parameter';
import { parameterLabel } from './parameterLabel';

function argumentMarkdown(name: string, argument: FunctionParameter): string {
  const header = `\`${name} ${parameterLabel(argument, 'call')}\``;

  return argument.description ? `${header}\n\n${argument.description}` : header;
}

export function zArgumentHover(projectTargets: FunctionTargets, cursor: Cursor) {
  const command = callAt(cursor.syntax.path);
  const site = command ? CallArgument.siteAt(command, cursor.offset) : null;
  const target =
    site?.current &&
    calledFunction({
      projectTargets,
      syntax: site.command.syntax,
      location: lookupLocation(cursor),
    });
  const active = target && site && CallArgument.active(target.info.args, site);

  if (target && active) {
    return {
      contents: markdownContent(argumentMarkdown(target.name, active.argument)),
    };
  }

  const owner = functionAt({ projectTargets, cursor, role: 'owner' });
  const argument =
    owner &&
    parameterArgument({ body: owner.definition.syntax.body, parameters: owner.info.args, cursor });

  return owner && argument
    ? {
        contents: markdownContent(argumentMarkdown(owner.name, argument)),
      }
    : null;
}
