import { skipLineContinuations } from '../../../zshGrammar/continuation/lineContinuations';
import type {
  CommandSubstitutionNode,
  ListNode,
  ProcessSubstitutionNode,
  WordNode,
  WordPartNode,
} from '../../ast';
import { Lexer } from '../../lexer';
import { indexTextRanges } from '../../source/textRangeIndex';
import { type CommentContext, createCommentContext } from '../comment';
import { appendDiagnostics, type ParserDiagnostic } from '../diagnostic';
import type { ParseSubstitution } from '../readers';
import { tokenCursor } from '../state/cursor';
import type { NodeResult, ParseState } from '../state/types';
import { createWordNode } from '../wordSyntax';
import { readWordTokens } from './composite/token';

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
  const prefix = usesBacktick ? 1 : skipLineContinuations(raw, 1) + 1;
  const closed = raw.endsWith(usesBacktick ? '`' : ')');
  const content = raw.slice(prefix, closed ? -1 : undefined);

  const lexed = Lexer.tokenize(content, { sourceFile });
  const rangeAt = indexTextRanges(range.start, raw);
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
    comments: createCommentContext(parsed.ast.comments, comments),
    diagnostics: [...parsed.diagnostics, ...lexical, ...closing],
  };
}

export function readWordNode(
  wordStart: ParseState,
  parseSubstitution: ParseSubstitution,
): NodeResult<WordNode> {
  const result = readWordTokens({ source: wordStart.source, index: wordStart.index });
  const syntax = createWordNode(result.tokens);
  const parts: WordPartNode[] = [];
  const diagnostics: ParserDiagnostic[] = [];

  // 新しく確定する断片と診断は出現順に蓄積し、解析途中のコメントだけを引き継ぐ。
  const comments = syntax.parts.reduce((previous, part) => {
    if (part.kind !== 'commandSubstitution' && part.kind !== 'processSubstitution') {
      parts.push(part);

      return previous;
    }

    const body = readSubstitutionBody(part, {
      sourceFile: wordStart.source.sourceFile,
      nesting: wordStart.nesting,
      comments: previous,
      parseSubstitution,
    });
    parts.push({ ...part, body: body.body });

    for (const diagnostic of body.diagnostics) {
      diagnostics.push(diagnostic);
    }

    return body.comments;
  }, wordStart.observations.comments);
  const next = tokenCursor(wordStart).advance(result.nextIndex - wordStart.index);

  return {
    node: { ...syntax, parts },
    nextState: {
      ...next,
      stopped: next.stopped || diagnostics.some((item) => item.kind === 'nestingLimitExceeded'),
      observations: {
        comments,
        diagnostics: appendDiagnostics(next.observations.diagnostics, diagnostics),
      },
    },
  };
}
