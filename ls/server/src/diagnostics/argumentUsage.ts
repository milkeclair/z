import { literalWord } from '../shellSemantics/literalWord';
import { simpleParameter } from '../shellSemantics/simpleParameter';
import { pushStack, type Stack } from '../util/stack';
import { readDecimal } from '../zshGrammar/decimal';
import { readVariableName } from '../zshGrammar/variableName';
import type { AstNode, WordNode } from '../zshParser/ast';

type ArgumentReference =
  | { readonly kind: 'positional'; readonly position: number }
  | { readonly kind: 'named'; readonly name: string };

export type ArgumentUsage =
  | { readonly kind: 'tracked'; readonly reads: Stack<ArgumentReference> | null }
  | { readonly kind: 'all' }
  | { readonly kind: 'uncertain' };

type UsageNode = Extract<
  AstNode,
  { kind: 'simpleCommand' | 'word' | 'opaqueCommand' | 'unknown' | 'hereDocument' }
>;

function use(usage: ArgumentUsage, name: string): ArgumentUsage {
  if (usage.kind !== 'tracked') {
    return usage;
  }

  if (name === '@' || name === '*') {
    return { kind: 'all' };
  }

  const reference: ArgumentReference =
    (readDecimal(name) ?? 0) === name.length
      ? { kind: 'positional', position: Number(name) }
      : { kind: 'named', name };

  return { kind: 'tracked', reads: pushStack(reference, usage.reads) };
}

function subscriptName(word: Pick<WordNode, 'raw' | 'range'>, referenceEnd: number): string | null {
  const rest = word.raw.slice(referenceEnd - word.range.start.offset);
  const close = rest.indexOf(']');

  return rest.startsWith('[') && close > 1 && readVariableName(rest, 1) === close
    ? rest.slice(1, close)
    : null;
}

function wordArgumentUsage(word: WordNode, initial: ArgumentUsage): ArgumentUsage {
  return word.parts.reduce<ArgumentUsage>((usage, part) => {
    if (usage.kind !== 'tracked') {
      return usage;
    }

    if (part.kind === 'variableReference') {
      const read = use(usage, part.name.value);
      const subscript = subscriptName(word, part.range.end.offset);

      return subscript ? use(read, subscript) : read;
    } else if (part.kind === 'parameterExpansion') {
      const name = simpleParameter(part.raw);

      return name === null ? { kind: 'uncertain' } : use(usage, name);
    } else if (part.kind === 'arithmeticExpansion') {
      return { kind: 'uncertain' };
    } else {
      return usage;
    }
  }, initial);
}

/** 静的に追跡できる読み取りだけを記録する。全引数読み取りや不確定な構文では未使用を判定しない。 */
export function observeArgumentUsage(usage: ArgumentUsage, node: UsageNode): ArgumentUsage {
  if (usage.kind !== 'tracked') {
    return usage;
  }

  if (
    node.kind === 'opaqueCommand' ||
    node.kind === 'unknown' ||
    (node.kind === 'hereDocument' && !node.header.quoted)
  ) {
    return { kind: 'uncertain' };
  } else if (node.kind === 'word') {
    return wordArgumentUsage(node, usage);
  } else if (
    node.kind === 'simpleCommand' &&
    node.syntax.commandName &&
    literalWord(node.syntax.commandName.word) === 'z.arg.named'
  ) {
    const named = node.syntax.arguments[0] && literalWord(node.syntax.arguments[0]);

    return named ? use(usage, named) : usage;
  } else {
    return usage;
  }
}
