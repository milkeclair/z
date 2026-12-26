import { literalWord } from '../../shellSemantics/literalWord';
import { readParameterReference } from '../../zshGrammar/parameterReference';
import type { AssignNode, SimpleCommandNode, SublistNode, WordNode } from '../../zshParser/ast';
import { parameterName } from './parameterReference';

function initializer(word: WordNode): string | null {
  const expansions = word.parts.filter(
    (part) => part.kind === 'variableReference' || part.kind === 'parameterExpansion',
  );

  if (expansions.length !== 1) {
    return null;
  }

  const expansion = expansions[0];
  const start = expansion.range.start.offset - word.range.start.offset;
  const end = expansion.range.end.offset - word.range.start.offset;
  const before = word.raw.slice(0, start);
  const after = word.raw.slice(end);

  const suffix = before === '"' && after.endsWith('"') ? after.slice(0, -1) : after;

  if (
    !(before === '' || before === '"') ||
    (suffix !== '' &&
      !(expansion.kind === 'variableReference' && suffix.startsWith('[') && suffix.endsWith(']')))
  ) {
    return null;
  }

  if (before === '"' && !after.endsWith('"')) {
    return null;
  }

  return expansion.kind === 'parameterExpansion'
    ? expansion.raw
    : `$${expansion.name.value}${suffix}`;
}

function namedReply(command: SimpleCommandNode, sublist: SublistNode | undefined): string | null {
  if (!sublist) {
    return null;
  }

  const index = sublist.rest.findIndex((rest) => rest.pipeline.first === command);

  if (index < 0 || sublist.rest[index].operator.type !== 'andIf') {
    return null;
  }

  const preceding = index === 0 ? sublist.first : sublist.rest[index - 1].pipeline;

  if (preceding.rest.length || preceding.first.kind !== 'simpleCommand') {
    return null;
  }

  const previous = preceding.first;

  if (
    !previous.syntax.commandName ||
    literalWord(previous.syntax.commandName.word) !== 'z.arg.named'
  ) {
    return null;
  }

  return previous.syntax.arguments[0] ? literalWord(previous.syntax.arguments[0]) : null;
}

type AliasSource = {
  readonly assignment: Pick<AssignNode, 'operator' | 'target' | 'value'>;
  readonly command: SimpleCommandNode;
  readonly sublist?: SublistNode;
};

/** 単純な代入で参照される引数名を識別する。変数や式の実行は行わない。 */
export function aliasSource({ assignment, command, sublist }: AliasSource): string | null {
  if (assignment.operator !== '=' || assignment.target.subscript || !assignment.value) {
    return null;
  }

  const raw = initializer(assignment.value.value);

  if (raw === '$REPLY') {
    return namedReply(command, sublist);
  } else {
    return raw ? parameterName(readParameterReference(raw)) : null;
  }
}
