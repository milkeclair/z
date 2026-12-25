import { horizontalWhitespaceEnd } from '../../util/horizontalWhitespaceEnd';
import { isHorizontalWhitespace } from '../../util/isHorizontalWhitespace';
import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack, stackValues } from '../../util/stack';
import { textWhileEnd } from '../../util/textWhileEnd';
import type { CommentNode } from '../../zshParser/ast';
import type { SourceRange } from '../../zshParser/source/location';
import { createTextRangeIndex, type TextRangeIndex } from '../../zshParser/source/textRangeIndex';
import { commentPayload } from '../comment';

type DirectiveArgument = {
  readonly kind: 'directiveArgument';
  readonly range: SourceRange;
  readonly raw: string;
  readonly value: string;
};

type Directive = {
  readonly kind: 'directive';
  readonly range: SourceRange;
  readonly raw: string;
  readonly namespace: string;
  readonly invocation: {
    readonly command: string;
    readonly arguments: readonly DirectiveArgument[];
  } | null;
};

export type ControlComment = {
  readonly kind: 'controlComment';
  readonly directives: readonly Directive[];
};

export type HydrationOptions = {
  readonly directiveNamespaces?: readonly string[];
};

const DefaultDirectiveNamespaces = ['zls'];

export function findDirectiveNamespace(payload: string, options: HydrationOptions): string | null {
  return (
    (options.directiveNamespaces ?? DefaultDirectiveNamespaces).find((name) =>
      payload.startsWith(`${name}:`),
    ) || null
  );
}

type DirectiveWord = {
  readonly raw: string;
  readonly start: number;
  readonly end: number;
};

function readDirectiveWord(text: string, offset: number): DirectiveWord | null {
  const start = horizontalWhitespaceEnd(text, offset);

  if (start >= text.length) {
    return null;
  }

  const end = textWhileEnd({ text, start }, (char) => !isHorizontalWhitespace(char));

  return { raw: text.slice(start, end), start, end };
}

function readDirectiveArguments({
  text,
  offset,
  rangeAt,
}: {
  readonly text: string;
  readonly offset: number;
  readonly rangeAt: TextRangeIndex;
}): readonly DirectiveArgument[] {
  const initial: {
    readonly offset: number;
    readonly arguments: Stack<DirectiveArgument> | null;
  } = { offset, arguments: null };

  return loop<typeof initial, readonly DirectiveArgument[]>(initial, (progress) => {
    const word = readDirectiveWord(text, progress.offset);

    if (!word) {
      return done(Array.from(stackValues(progress.arguments)).toReversed());
    }

    const argument: DirectiveArgument = {
      kind: 'directiveArgument',
      raw: word.raw,
      value: word.raw,
      range: rangeAt(word.start, word.end),
    };

    return again({ offset: word.end, arguments: pushStack(argument, progress.arguments) });
  });
}

export function parseDirective(
  comment: CommentNode,
  options: HydrationOptions = {},
): Directive | null {
  const payload = commentPayload(comment);
  const namespace = findDirectiveNamespace(payload.text, options);

  if (!namespace) {
    return null;
  }

  const rangeAt = createTextRangeIndex(comment.range.start, comment.text);
  const command = readDirectiveWord(comment.text, payload.start + namespace.length + 1);

  return {
    kind: 'directive',
    range: rangeAt(payload.start, comment.text.length),
    raw: payload.text,
    namespace,
    invocation: command
      ? {
          command: command.raw,
          arguments: readDirectiveArguments({ text: comment.text, offset: command.end, rangeAt }),
        }
      : null,
  };
}
