import type {
  AstNode,
  CommentNode,
  FileNode,
  FunctionDefinitionNode,
  SimpleCommandNode,
  WordNode,
} from '../../../src/zshParser/ast';
import { foldAst } from '../../../src/zshParser/astTraversal/fold';
import type { Token } from '../../../src/zshParser/lexer';
import { sourceRangeValidator } from './sourceRangeValidator';

type SourceCheck = {
  readonly source: string;
  readonly validRange: ReturnType<typeof sourceRangeValidator>;
  readonly issues: string[];
};

// 文書コメントの所有関係とsourceの参照を検証する対象。
type ReferenceNode =
  | Pick<FunctionDefinitionNode, 'kind' | 'leadingDoc'>
  | Pick<SimpleCommandNode, 'kind' | 'semantic' | 'syntax'>;

function nodeRaw(node: AstNode): string | undefined {
  if ('raw' in node) {
    return node.raw;
  }

  if ('outerSyntax' in node && 'raw' in node.outerSyntax) {
    return node.outerSyntax.raw;
  }

  return undefined;
}

function checkWord(node: WordNode, issues: string[]): void {
  const text = node.parts
    .map((part) => {
      if (part.kind === 'stringLiteral') {
        return part.value;
      }

      if (part.kind === 'variableReference') {
        return part.sigil + part.name.value;
      }

      return part.raw;
    })
    .join('');

  if (text !== node.raw) {
    issues.push('wordParts');
  }

  const end = node.parts.reduce((offset, part) => {
    if (part.range.start.offset !== offset) {
      issues.push('wordPartCoverage');
    }

    return part.range.end.offset;
  }, node.range.start.offset);

  if (end !== node.range.end.offset) {
    issues.push('wordPartCoverage');
  }
}

/** Lexerの字句とASTの原文全体の境界を、個々のノードとは独立に検証する。 */
function checkFileCoverage(
  { source, validRange, issues }: SourceCheck,
  {
    tokens,
    fileRange,
    eofRange,
  }: {
    readonly tokens: readonly Token[];
    readonly fileRange: FileNode['range'];
    readonly eofRange: FileNode['range'];
  },
): void {
  const coverage = tokens.reduce((offset, token) => {
    if (
      !validRange(token.range) ||
      token.range.start.offset !== offset ||
      token.value !== source.slice(token.range.start.offset, token.range.end.offset)
    ) {
      issues.push('tokenCoverage');
    }

    return token.range.end.offset;
  }, 0);

  if (coverage !== source.length || tokens.at(-1)?.kind !== 'eof') {
    issues.push('tokenCoverage');
  }

  if (fileRange.start.offset !== 0 || fileRange.end.offset !== source.length) {
    issues.push('fileRange');
  }

  if (eofRange.start.offset !== source.length || eofRange.end.offset !== source.length) {
    issues.push('eofRange');
  }
}

function checkBasic(node: AstNode, { source, validRange, issues }: SourceCheck): void {
  const raw = nodeRaw(node);

  if (!validRange(node.range)) {
    issues.push(`nodeRange:${node.kind}`);
  }

  if (node.kind === 'unknown') {
    issues.push('unknown');
  }

  if (raw !== undefined && raw !== source.slice(node.range.start.offset, node.range.end.offset)) {
    issues.push(`rawRange:${node.kind}`);
  }

  if (
    node.kind === 'stringLiteral' &&
    node.value !== source.slice(node.range.start.offset, node.range.end.offset)
  ) {
    issues.push('literalRange');
  }
}

function checkReferences(
  node: ReferenceNode,
  {
    comments,
    issues,
  }: {
    readonly comments: ReadonlyMap<number, CommentNode>;
    readonly issues: string[];
  },
): void {
  if (node.kind === 'functionDefinition' && node.leadingDoc) {
    for (const comment of node.leadingDoc.comments) {
      if (comments.get(comment.range.start.offset) !== comment) {
        issues.push('commentIdentity');
      }
    }
  }

  if (
    node.kind === 'simpleCommand' &&
    node.semantic.role === 'source' &&
    node.semantic.source.target !== (node.syntax.arguments[0] ?? null)
  ) {
    issues.push('sourceIdentity');
  }
}

export function astContractViolations({
  ast,
  tokens,
  source,
}: {
  readonly ast: FileNode;
  readonly tokens: readonly Token[];
  readonly source: string;
}): readonly string[] {
  const validRange = sourceRangeValidator(source);
  // 有効なファイルでは違反配列をノードごとに生成しない。違反があった場合だけ記録する。
  const issues: string[] = [];
  const sourceCheck = { source, validRange, issues };
  checkFileCoverage(sourceCheck, { tokens, fileRange: ast.range, eofRange: ast.syntax.eof.range });

  const comments = new Map(ast.comments.map((comment) => [comment.range.start.offset, comment]));
  const referenceCheck = { comments, issues };

  if (comments.size !== ast.comments.length) {
    issues.push('duplicateComment');
  }

  foldAst(ast, {
    initial: undefined,
    reduce: (previous, { node }) => {
      checkBasic(node, sourceCheck);

      if (node.kind === 'word') {
        checkWord(node, issues);
      }

      if (node.kind === 'functionDefinition' || node.kind === 'simpleCommand') {
        checkReferences(node, referenceCheck);
      }

      return { accumulator: previous };
    },
    includeRelated: true,
  });

  return issues;
}
