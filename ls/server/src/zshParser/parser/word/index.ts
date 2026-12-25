import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type {
  CommandSubstitutionNode,
  ListNode,
  ProcessSubstitutionNode,
  WordNode,
  WordPartNode,
} from '../../ast';
import { Lexer } from '../../lexer';
import { createTextRangeIndex } from '../../source/textRangeIndex';
import { type CommentContext, mergeComments } from '../comment';
import { appendDiagnostics, type ParserDiagnostic } from '../diagnostic';
import type { ParseSubstitution } from '../readers';
import { advanceState } from '../state/cursor';
import type { NodeResult, ParseState } from '../state/types';
import { createCompositeWordNode } from './composite/node';
import { readWordTokens } from './composite/token';
import { createWordNode } from './single';

type BodyResult = {
  readonly body: ListNode;
  readonly comments: CommentContext;
  readonly diagnostics: readonly ParserDiagnostic[];
};

function readSubstitutionBody(
  part: CommandSubstitutionNode | ProcessSubstitutionNode,
  source: {
    readonly sourceFile: string;
    readonly nesting: ParseState['nesting'];
    readonly comments: CommentContext;
    readonly parseSubstitution: ParseSubstitution;
  },
): BodyResult {
  const { raw, range } = part;
  const { sourceFile, nesting, comments, parseSubstitution } = source;

  const usesBacktick = raw.startsWith('`');
  const prefix = usesBacktick ? 1 : 2;
  const closed = raw.endsWith(usesBacktick ? '`' : ')');
  const content = raw.slice(prefix, closed ? -1 : undefined);

  const lexed = Lexer.tokenize(content, { sourceFile });
  const rangeAt = createTextRangeIndex(range.start, raw);
  const tokens = lexed.tokens.map((token) => {
    const translatedRange = rangeAt(
      token.range.start.offset + prefix,
      token.range.end.offset + prefix,
    );

    if (token.kind === 'hereDocBody' || token.kind === 'hereDocEnd') {
      return {
        ...token,
        range: translatedRange,
        hereDoc: {
          ...token.hereDoc,
          operatorOffset: token.hereDoc.operatorOffset + range.start.offset + prefix,
        },
      };
    } else {
      return { ...token, range: translatedRange };
    }
  });

  const parsed = parseSubstitution(tokens, {
    sourceFile,
    comments,
    nesting: { depth: nesting.depth + 1, limit: nesting.limit },
  });
  const lexical = lexed.diagnostics.map(
    (diagnostic): ParserDiagnostic => ({
      kind: 'unexpectedToken',
      message: diagnostic.message,
      sourceFile,
      range: rangeAt(diagnostic.range.start.offset + prefix, diagnostic.range.end.offset + prefix),
    }),
  );
  const closing: readonly ParserDiagnostic[] = closed
    ? []
    : [
        {
          kind: 'missingClosingParen',
          message: 'Missing substitution closing parenthesis',
          sourceFile,
          range,
        },
      ];

  return {
    body: parsed.ast.syntax.body,
    comments: mergeComments(comments, parsed.ast.comments),
    diagnostics: [...parsed.diagnostics, ...lexical, ...closing],
  };
}

export function readWordNode(
  wordStart: ParseState,
  parseSubstitution: ParseSubstitution,
): NodeResult<WordNode> {
  const result = readWordTokens({ source: wordStart.source, index: wordStart.index });
  const syntax =
    result.tokens.length === 1
      ? createWordNode(result.tokens[0])
      : createCompositeWordNode(result.tokens);
  const parsed = syntax.parts.reduce<{
    readonly parts: Stack<WordPartNode> | null;
    readonly comments: CommentContext;
    readonly diagnostics: Stack<readonly ParserDiagnostic[]> | null;
  }>(
    (previous, part) => {
      if (part.kind !== 'commandSubstitution' && part.kind !== 'processSubstitution') {
        return {
          parts: pushStack(part, previous.parts),
          comments: previous.comments,
          diagnostics: previous.diagnostics,
        };
      }

      const body = readSubstitutionBody(part, {
        sourceFile: wordStart.source.sourceFile,
        nesting: wordStart.nesting,
        comments: previous.comments,
        parseSubstitution,
      });

      return {
        parts: pushStack({ ...part, body: body.body }, previous.parts),
        comments: body.comments,
        diagnostics: body.diagnostics.length
          ? pushStack(body.diagnostics, previous.diagnostics)
          : previous.diagnostics,
      };
    },
    {
      parts: null,
      comments: wordStart.observations.comments,
      diagnostics: null,
    },
  );
  const next = advanceState(wordStart, result.nextIndex - wordStart.index);
  const diagnostics = Array.from(stackValues(parsed.diagnostics)).toReversed().flat();

  return {
    node: { ...syntax, parts: Array.from(stackValues(parsed.parts)).toReversed() },
    nextState: {
      ...next,
      stopped: next.stopped || diagnostics.some((item) => item.kind === 'nestingLimitExceeded'),
      observations: {
        comments: parsed.comments,
        diagnostics: appendDiagnostics(next.observations.diagnostics, diagnostics),
      },
    },
  };
}
