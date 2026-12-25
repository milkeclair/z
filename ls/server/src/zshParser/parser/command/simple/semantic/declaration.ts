import { readVariableName } from '../../../../../zshGrammar/variableName';
import type {
  AssignNode,
  DeclarationKind,
  DeclarationSyntaxMode,
  OptionNode,
  PrecommandModifierType,
  SimpleCommandSemantic,
  SimpleCommandSyntax,
  VariableNameNode,
  WordNode,
} from '../../../../ast';
import { rangeWithinText } from '../../../../source/rangeWithinText';
import { createOptionNodeFromWord } from '../../../option';
import { createVariableNameNode } from '../../../word';
import { createAssignNodeFromWord } from '../assign';

const Empty = '';
const Dash = '-';

export function createDeclarationSemantic(
  syntax: Pick<SimpleCommandSyntax, 'commandName' | 'precommandModifiers' | 'arguments'>,
): SimpleCommandSemantic | null {
  const kind = declarationKind(syntax.commandName?.value ?? Empty);

  if (!kind || hasPrecommandModifier(syntax.precommandModifiers, 'command')) {
    return null;
  } else {
    const classified = syntax.arguments.flatMap((word) => {
      const argument = declarationArgument(word);

      return argument ? [argument] : [];
    });

    return {
      role: 'declaration',
      declaration: {
        kind,
        syntaxMode: declarationSyntaxMode(syntax.precommandModifiers),
        options: classified.filter((argument) => argument.kind === 'option'),
        assignments: classified.filter((argument) => argument.kind === 'assign'),
        names: classified.filter((argument) => argument.kind === 'variableName'),
      },
    };
  }
}

function declarationSyntaxMode(
  modifiers: SimpleCommandSyntax['precommandModifiers'],
): DeclarationSyntaxMode {
  if (hasPrecommandModifier(modifiers, 'builtin')) {
    return 'builtinInterface';
  } else {
    return 'reservedWord';
  }
}

function hasPrecommandModifier(
  modifiers: SimpleCommandSyntax['precommandModifiers'],
  type: PrecommandModifierType,
): boolean {
  return modifiers.some((modifier) => modifier.type === type);
}

/** 宣言の引数が担う意味を一度だけ判別する。未対応の書式は構文側に残す。 */
function declarationArgument(word: WordNode): OptionNode | AssignNode | VariableNameNode | null {
  if (word.raw.startsWith(Dash) && word.raw !== Dash) {
    return createOptionNodeFromWord(word, null);
  } else if (readVariableName(word.raw) === word.raw.length) {
    return createVariableNameNode({
      value: word.raw,
      range: rangeWithinText(
        { range: word.range, text: word.raw },
        { start: 0, end: word.raw.length },
      ),
    });
  } else {
    return createAssignNodeFromWord(word);
  }
}

function declarationKind(value: string): DeclarationKind | null {
  if (
    value === 'local' ||
    value === 'typeset' ||
    value === 'export' ||
    value === 'readonly' ||
    value === 'declare' ||
    value === 'integer' ||
    value === 'float'
  ) {
    return value;
  } else {
    return null;
  }
}
