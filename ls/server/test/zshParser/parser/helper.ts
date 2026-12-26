import type {
  CommandNode,
  ListItemNode,
  SimpleCommandNode,
  SublistNode,
  WordPartNode,
} from '../../../src/zshParser/ast';
import type { SourceRange } from '../../../src/zshParser/source/location';
import type { Token } from '../../../src/zshParser/token';
import { parseSource } from '../../support/parseSource';

export const TestSourceFile = 'test.zsh';

export function parse(input: string) {
  return parseSource(input, TestSourceFile);
}

export function commandFromItem(item: ListItemNode | undefined): CommandNode {
  if (!item) {
    throw new Error('listItemがありません');
  } else if (item.sublist.kind !== 'sublist') {
    return item.sublist;
  } else {
    return item.sublist.first.first;
  }
}

export function simpleCommandFromItem(item: ListItemNode | undefined): SimpleCommandNode {
  const command = commandFromItem(item);

  if (command.kind !== 'simpleCommand') {
    throw new Error(`simpleCommandではありません: ${command.kind}`);
  } else {
    return command;
  }
}

export function sublistFromItem(item: ListItemNode | undefined): SublistNode {
  if (!item) {
    throw new Error('listItemがありません');
  } else if (item.sublist.kind !== 'sublist') {
    throw new Error(`sublistではありません: ${item.sublist.kind}`);
  } else {
    return item.sublist;
  }
}

export function tokensInRange(tokens: readonly Token[], range: SourceRange): readonly Token[] {
  return tokens.filter(
    (token) =>
      range.start.offset < token.range.end.offset && token.range.start.offset < range.end.offset,
  );
}

/** 順序を比較できる、名前が連番の入力を作る。 */
export function numberedInputs({
  prefix,
  count,
  suffix = '',
}: {
  readonly prefix: string;
  readonly count: number;
  readonly suffix?: string;
}): string[] {
  return Array.from(Array.from({ length: count }).keys(), (index) => `${prefix}${index}${suffix}`);
}

/** 単語の各構文ノードが保持する表記からrawを復元する。 */
export function partsRaw(parts: readonly WordPartNode[]): string {
  return parts.map(partRaw).join('');
}

function partRaw(part: WordPartNode): string {
  if (part.kind === 'stringLiteral') {
    return part.value;
  } else if (part.kind === 'variableReference') {
    return `${part.sigil}${part.name.value}`;
  } else {
    return part.raw;
  }
}

/** 単独のprintの引数を含め、複合コマンドの本体を期待する構文モデル。 */
export function printBody(argument: string) {
  return {
    kind: 'list',
    items: [
      {
        sublist: {
          first: {
            first: {
              kind: 'simpleCommand',
              syntax: { commandName: { value: 'print' }, arguments: [{ raw: argument }] },
            },
          },
        },
      },
    ],
  };
}
