import { literalWord } from '../shellSemantics/literalWord';
import { pushStack, type Stack, stackValues } from '../util/stack';
import type { SimpleCommandSyntax, WordNode } from '../zshParser/ast';
import type { DeclarationFact } from './declarations';
import { moduleBuiltins } from './modules';

type AliasKind = 'aliases' | 'globalAliases' | 'suffixAliases';

type AliasScan = {
  readonly kind: AliasKind;
  readonly facts: Stack<DeclarationFact> | null;
};

function aliasKind(flags: string, previous: AliasKind): AliasKind {
  if (flags.includes('s')) {
    return 'suffixAliases';
  } else if (flags.includes('g')) {
    return 'globalAliases';
  } else {
    return previous;
  }
}

function aliasDeclarations(words: readonly WordNode[]): readonly DeclarationFact[] {
  const initial: AliasScan = { kind: 'aliases', facts: null };
  const result = words.reduce<AliasScan>((progress, word) => {
    const value = literalWord(word);

    if (!value) {
      return progress;
    }

    if (value.startsWith('-')) {
      return { kind: aliasKind(value, progress.kind), facts: progress.facts };
    }

    const equals = value.indexOf('=');

    return equals > 0
      ? {
          kind: progress.kind,
          facts: pushStack({ kind: progress.kind, name: value.slice(0, equals) }, progress.facts),
        }
      : progress;
  }, initial);

  return Array.from(stackValues(result.facts)).toReversed();
}

type DeclarationSyntax = Pick<
  SimpleCommandSyntax,
  'commandName' | 'arguments' | 'precommandModifiers'
>;

/** コマンド自身の宣言だけを読み取り、ファイルの記号表の更新は行わない。 */
export function declarationFacts(syntax: DeclarationSyntax): readonly DeclarationFact[] {
  const name = syntax.commandName && literalWord(syntax.commandName.word);

  if (name === 'autoload') {
    return syntax.arguments.flatMap((word) => {
      const value = literalWord(word);

      return value && !value.startsWith('-') && !value.startsWith('+')
        ? [{ kind: 'autoloads', name: value.slice(value.lastIndexOf('/') + 1) }]
        : [];
    });
  } else if (name === 'zmodload') {
    return moduleBuiltins(syntax).map((name) => ({ kind: 'builtins', name }));
  } else if (name === 'alias') {
    return aliasDeclarations(syntax.arguments);
  } else {
    return [];
  }
}
