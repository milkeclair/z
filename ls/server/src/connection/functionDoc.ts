import type { FunctionInfo } from '../refreshFunctions/functionInfo';
import type { FunctionParameter } from '../zshHydrator/contracts';

import { parameterLabel } from './parameterLabel';

function formatArgument(argument: FunctionParameter): string {
  return `- \`${parameterLabel(argument, 'declaration')}:\` ${argument.description}`;
}

export function functionMarkdown(
  funcName: string,
  { documentation: comment, args }: FunctionInfo,
): string {
  const description = comment.description
    ? [...comment.description.split('\n').map((line) => `${line}  `), '']
    : [];
  const parameters = args.length ? ['**Parameters:**', '', ...args.map(formatArgument), ''] : [];
  const returns =
    comment.reply || comment.return
      ? [
          '**Returns:**',
          '',
          ...(comment.reply ? [`- \`REPLY\`: ${comment.reply}`] : []),
          ...(comment.return ? [`- \`return\`: ${comment.return}`] : []),
          '',
        ]
      : [];
  const example = comment.example ? ['**Example:**', '```zsh', comment.example, '```'] : [];

  return [
    '```zsh',
    `${funcName}()`,
    '```',
    '---',
    ...description,
    ...parameters,
    ...returns,
    ...example,
  ].join('\n');
}
