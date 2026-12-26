import type { CommandNode, FileNode, GroupCommandNode } from '../../../src/zshParser/ast';
import { parseSource } from '../../support/parseSource';

/** コマンドを一段の group・list・listItem・sublist・pipeline で包む。 */
function wrapGroup(command: CommandNode): GroupCommandNode {
  const range = command.range;
  const pipeline = { kind: 'pipeline' as const, range, prefix: null, rest: [], first: command };
  const sublist = { kind: 'sublist' as const, range, rest: [], first: pipeline };
  const item = { kind: 'listItem' as const, range, terminator: null, sublist };

  return {
    kind: 'groupCommand',
    range,
    outerSyntax: { braces: { open: range, close: range }, postBodyRedirects: [] },
    always: null,
    body: { kind: 'list', range, items: [item] },
  };
}

/** 実際の構文木のコマンドを、指定した深さのgroupで包む。 */
export function deeplyGroupedFile(nestingDepth: number): FileNode {
  const sample = parseSource('echo ok').ast;
  const first = sample.syntax.body.items[0];

  if (first.sublist.kind !== 'sublist') {
    throw new Error('sublist required');
  }

  const initialCommand: CommandNode = first.sublist.first.first;
  const command = Array.from({ length: nestingDepth }).reduce<CommandNode>(
    wrapGroup,
    initialCommand,
  );

  return {
    ...sample,
    syntax: {
      ...sample.syntax,
      body: {
        ...sample.syntax.body,
        items: [
          {
            ...first,
            sublist: { ...first.sublist, first: { ...first.sublist.first, first: command } },
          },
        ],
      },
    },
  };
}
