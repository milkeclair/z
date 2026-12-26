import { again, done, loop } from '../../util/loop';
import { lowerBound } from '../../util/search';
import type { ZshFileHydration } from '../../zshHydrator/fileHydration';
import type { AstNode } from '../../zshParser/ast';
import { locate } from '../../zshParser/astTraversal/query';
import type { Token } from '../../zshParser/lexer';
import type { CursorRequest, CursorSource } from './cursorSource';
import { sourceAt } from './cursorSource';

export type Cursor = Omit<CursorSource, 'content'> & {
  readonly syntax: {
    readonly path: readonly AstNode[];
    readonly token: Token | null;
  };
};

type TokenSelection = {
  readonly selected: number;
  readonly token: Token | null;
};

type TokenInput = {
  readonly tokens: readonly Token[];
  readonly content: string;
  readonly offset: number;
};

function previousSyntaxToken({ tokens, content, offset }: TokenInput): TokenSelection {
  const selected = loop(Math.max(0, offset - 1), (index) =>
    index > 0 && (content[index] === ' ' || content[index] === '\t' || content[index] === '\r')
      ? again(index - 1)
      : done(index),
  );

  return loop<TokenSelection, TokenSelection>(
    { selected, token: tokenAtOffset(tokens, selected) },
    (current) => {
      const token = current.token;

      if (!token || (token.kind !== 'whitespace' && token.kind !== 'continuation')) {
        return done(current);
      }

      if (token.range.start.offset === 0) {
        return done({ ...current, token: null });
      }

      const selected = token.range.start.offset - 1;

      return again({ selected, token: tokenAtOffset(tokens, selected) });
    },
  );
}

type SyntaxInput = TokenInput & { readonly query: ZshFileHydration['indexes']['query'] };

function syntaxAt({ query, tokens, content, offset }: SyntaxInput): Cursor['syntax'] | null {
  const direct = locate(query, offset);

  if (direct?.kind === 'comment') {
    return null;
  }

  const token = tokenAtOffset(tokens, offset);
  const usePrevious =
    token?.kind !== 'word' ||
    offset >= token.range.end.offset ||
    (direct?.kind === 'syntax' &&
      (direct.node.kind === 'commandSubstitution' || direct.node.kind === 'processSubstitution'));
  const chosen = usePrevious
    ? previousSyntaxToken({ tokens, content, offset })
    : { selected: offset, token };

  if (
    chosen.token?.kind === 'comment' ||
    chosen.token?.kind === 'hereDocBody' ||
    chosen.token?.kind === 'hereDocEnd'
  ) {
    return null;
  }

  const location = chosen.selected === offset ? direct : locate(query, chosen.selected);

  if (location?.kind === 'comment') {
    return null;
  }

  const path = location?.kind === 'syntax' ? location.path : [];

  if (path.some((node) => node.kind === 'opaqueCommand' || node.kind === 'hereDocument')) {
    return null;
  }

  return { path, token: chosen.token };
}

export function cursorAt(request: CursorRequest): Cursor | null {
  const source = sourceAt(request);

  if (!source) {
    return null;
  }

  const { content, ...context } = source;
  const syntax = syntaxAt({
    query: context.file.indexes.query,
    tokens: context.file.analysis.tokens,
    content,
    offset: context.offset,
  });

  return syntax ? { ...context, syntax } : null;
}

function tokenAtOffset(tokens: readonly Token[], offset: number): Token | null {
  const index = lowerBound(tokens.length, (index) => tokens[index].range.end.offset <= offset);
  const token = tokens[index];

  return token && offset >= token.range.start.offset ? token : null;
}
