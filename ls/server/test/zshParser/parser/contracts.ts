import type {
  AstNode,
  FileNode,
  FunctionDefinitionNode,
  SimpleCommandNode,
  WordNode,
} from '../../../src/zshParser/ast';
import { foldAst } from '../../../src/zshParser/astTraversal/fold';
import type { Token } from '../../../src/zshParser/lexer';
import type { SourcePosition, SourceRange } from '../../../src/zshParser/source/location';

// 共通の検証では原文の範囲と、保持した文字列だけを参照する。
type BasicNode = Pick<AstNode, 'kind' | 'range'> & {
  readonly value?: unknown;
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

export function astContractViolations(
  ast: FileNode,
  tokens: readonly Token[],
  source: string,
): readonly string[] {
  const lines = [
    0,
    ...source.matchAll(/\r\n|[\r\n]/g).map((newline) => newline.index + newline[0].length),
  ];

  function validPosition(position: SourcePosition): boolean {
    if (
      !Number.isSafeInteger(position.offset) ||
      position.offset < 0 ||
      position.offset > source.length
    ) {
      return false;
    }

    if (
      !Number.isSafeInteger(position.line) ||
      position.line < 0 ||
      position.line >= lines.length
    ) {
      return false;
    }

    const start = lines[position.line];
    const end = lines[position.line + 1] ?? source.length + 1;

    return (
      start <= position.offset &&
      position.offset < end &&
      position.character === position.offset - start
    );
  }

  function validRange(range: SourceRange): boolean {
    return (
      validPosition(range.start) &&
      validPosition(range.end) &&
      range.start.offset <= range.end.offset
    );
  }

  // 有効なファイルでは違反配列をノードごとに生成しない。違反があった場合だけ記録する。
  const issues: string[] = [];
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
  const comments = new Map(ast.comments.map((comment) => [comment.range.start.offset, comment]));

  if (coverage !== source.length || tokens.at(-1)?.kind !== 'eof') {
    issues.push('tokenCoverage');
  }

  if (ast.range.start.offset !== 0 || ast.range.end.offset !== source.length) {
    issues.push('fileRange');
  }

  if (
    ast.syntax.eof.range.start.offset !== source.length ||
    ast.syntax.eof.range.end.offset !== source.length
  ) {
    issues.push('eofRange');
  }

  if (comments.size !== ast.comments.length) {
    issues.push('duplicateComment');
  }

  function checkBasic(node: BasicNode, raw: string | undefined): void {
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

  function checkWord(node: WordNode): void {
    const text = node.parts
      .map((part) =>
        part.kind === 'stringLiteral'
          ? part.value
          : part.kind === 'variableReference'
            ? part.sigil + part.name.value
            : part.raw,
      )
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

  function checkReferences(node: ReferenceNode): void {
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

  foldAst(ast, {
    initial: undefined,
    reduce: (previous, { node }) => {
      checkBasic(node, nodeRaw(node));

      if (node.kind === 'word') {
        checkWord(node);
      }

      if (node.kind === 'functionDefinition' || node.kind === 'simpleCommand') {
        checkReferences(node);
      }

      return { accumulator: previous };
    },
    includeRelated: true,
  });

  return issues;
}
