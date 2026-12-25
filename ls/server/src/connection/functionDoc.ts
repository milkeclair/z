import { MarkupKind } from 'vscode-languageserver/node';
import type { FunctionDocumentationView } from '../refreshFunctions/functionInfo';
import type { FunctionParameter } from '../zshHydrator';

function argumentName(argument: FunctionParameter): string {
  return argument.kind === 'positional' ? argument.position.toString() : argument.name;
}

function argumentToken(argument: FunctionParameter): string {
  return argument.kind === 'named' ? `${argument.name}=` : `$${argumentName(argument)}`;
}

/** コード型と許可値を、関数コメントと同じ形式で表示する。 */
function argumentType(arg: FunctionParameter): string {
  if (arg.code === null) {
    return '';
  }

  const values = arg.code.map(
    (value) => `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`,
  );

  return `[${['code', ...values].join(' | ')}]`;
}

/** 呼び出し用の引数表記へ、型アノテーションを付ける。 */
export function argumentDisplay(arg: FunctionParameter): string {
  const annotation = argumentType(arg);

  return argumentToken(arg) + (annotation ? ` ${annotation}` : '');
}

export function argumentMarkdown(name: string, argument: FunctionParameter): string {
  const header = `\`${name} ${argumentDisplay(argument)}\``;

  return argument.description ? `${header}\n\n${argument.description}` : header;
}

export function markdownDocumentation(value: string): {
  readonly kind: 'markdown';
  readonly value: string;
} {
  return {
    kind: MarkupKind.Markdown,
    value,
  };
}

function formatArgument(argument: FunctionParameter): string {
  const optional = argument.optional ? '?' : '';
  const type = argumentType(argument);
  const annotation = type ? ` ${type}` : '';

  return `- \`$${argumentName(argument)}${optional}${annotation}:\` ${argument.description}`;
}

export function functionMarkdown(
  comment: FunctionDocumentationView,
  funcName: string,
  args: readonly FunctionParameter[],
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
