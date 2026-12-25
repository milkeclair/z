import type { Position } from 'vscode-languageserver/node';
import { textPosition } from '../embeddedSource/textCoordinates';
import { commandDispatch } from '../shellSemantics/commandDispatch';
import { literalWord } from '../shellSemantics/literalWord';
import type { Token } from '../zshParser/lexer';
import type { SourceRange } from '../zshParser/source/location';
import { callAt } from './ast/callAt';
import type { Cursor } from './ast/cursor';
import { containsCursor } from './ast/cursorRange';

const COMMAND_SEPARATORS = new Set([
  'semicolon',
  'andIf',
  'orIf',
  'pipe',
  'pipeErr',
  'background',
  'backgroundPipe',
  'backgroundBang',
  'leftBrace',
  'leftParen',
]);
const COMMAND_KEYWORDS = new Set([
  'if',
  'then',
  'elif',
  'else',
  'while',
  'until',
  'do',
  'time',
  'coproc',
]);

function isCommandSeparator(token: Token | null): boolean {
  return (
    token?.kind === 'newline' ||
    (token?.kind === 'operator' && COMMAND_SEPARATORS.has(token.operatorKind ?? ''))
  );
}

function followsCommandKeyword(cursor: Pick<Cursor, 'syntax' | 'offset'>): boolean {
  const token = cursor.syntax.token;

  return (
    token?.kind === 'word' &&
    cursor.offset >= token.range.end.offset &&
    token.quoteKind === 'none' &&
    COMMAND_KEYWORDS.has(token.value)
  );
}

function startsSubstitutionBody(cursor: Pick<Cursor, 'syntax' | 'offset'>): boolean {
  const substitution = cursor.syntax.path.findLast(
    (node) => node.kind === 'commandSubstitution' || node.kind === 'processSubstitution',
  );

  if (!substitution?.body) {
    return false;
  }

  return (
    cursor.offset >= substitution.body.range.start.offset &&
    cursor.offset <=
      (substitution.body.items[0]?.range.start.offset ?? substitution.body.range.end.offset)
  );
}

function insideCompoundHeader(cursor: Pick<Cursor, 'syntax' | 'offset'>): boolean {
  return cursor.syntax.path.some((node) => {
    switch (node.kind) {
      case 'forCommand':
      case 'selectCommand':
      case 'foreachCommand':
        return cursor.offset < node.body.range.start.offset;
      case 'caseCommand':
        return !node.arms.some(
          (arm) =>
            arm.body.range.start.offset <= cursor.offset &&
            cursor.offset <= arm.body.range.end.offset,
        );
      default:
        return false;
    }
  });
}

function canStartCommand(cursor: Pick<Cursor, 'syntax' | 'offset'>): boolean {
  if (startsSubstitutionBody(cursor)) {
    return true;
  }

  const keyword = followsCommandKeyword(cursor);
  const token = cursor.syntax.token;

  if (token && token.kind !== 'eof' && !isCommandSeparator(token) && !keyword) {
    return false;
  }

  const insideWord = cursor.syntax.path.some(
    (node) =>
      node.kind === 'word' ||
      node.kind === 'assign' ||
      node.kind === 'redirect' ||
      node.kind === 'precommandModifier' ||
      node.kind === 'arithmeticExpansion',
  );

  return !insideWord && (keyword || !insideCompoundHeader(cursor));
}

export function completionAtCursor(
  cursor: Pick<Cursor, 'syntax' | 'offset' | 'program'>,
  requestPosition: Position,
): {
  readonly prefix: string;
  readonly range: SourceRange;
} | null {
  const call = callAt(cursor.syntax.path);
  const word = call?.syntax.commandName?.word;

  if (word && containsCursor(word.range, cursor.offset)) {
    if (
      commandDispatch(call.syntax.precommandModifiers).mode !== 'default' ||
      word.range.start.line !== word.range.end.line
    ) {
      return null;
    }

    const prefix = literalWord(word, cursor.offset - word.range.start.offset);

    return prefix === null ? null : { prefix, range: word.range };
  }

  if (!canStartCommand(cursor)) {
    return null;
  }

  const position = cursor.program
    ? textPosition(cursor.program.embedding.decoded.lineStarts, cursor.offset)
    : { ...requestPosition, offset: cursor.offset };

  return { prefix: '', range: { start: position, end: position } };
}
