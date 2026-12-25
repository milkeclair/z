import { lowerBound } from '../util/search';
import type { CommentNode, DocBlockNode, FileNode, FunctionDefinitionNode } from '../zshParser/ast';
import { findAll } from '../zshParser/astTraversal/findAll';
import { mapAst } from '../zshParser/astTraversal/map';
import type { ControlComment, HydrationOptions } from './directive';
import type { FunctionDocumentation } from './documentation';
import { hydrationPlan } from './hydrationPlan';

type HydratedDocBlock = DocBlockNode & {
  readonly hydration: FunctionDocumentation;
};

type HydratedComment = CommentNode & {
  readonly hydration: ControlComment;
};

function isHydratedDocBlock(node: DocBlockNode): node is HydratedDocBlock {
  return (
    'hydration' in node &&
    typeof node.hydration === 'object' &&
    node.hydration !== null &&
    'kind' in node.hydration &&
    node.hydration.kind === 'functionDocumentation'
  );
}

function isHydratedComment(node: CommentNode): node is HydratedComment {
  return (
    'hydration' in node &&
    typeof node.hydration === 'object' &&
    node.hydration !== null &&
    'kind' in node.hydration &&
    node.hydration.kind === 'controlComment'
  );
}

export function documentationOf(
  node: FunctionDefinitionNode | DocBlockNode,
): FunctionDocumentation | null {
  const block = node.kind === 'functionDefinition' ? node.leadingDoc : node;

  return block && isHydratedDocBlock(block) ? block.hydration : null;
}

export function directivesOf(node: CommentNode): ControlComment['directives'] {
  return isHydratedComment(node) ? node.hydration.directives : [];
}

function hydrateComment(node: CommentNode, control: ControlComment | undefined): CommentNode {
  if (control) {
    const hydrated: HydratedComment = { ...node, hydration: control };

    return hydrated;
  }

  if (isHydratedComment(node)) {
    const { hydration: _hydration, ...syntax } = node;

    return syntax;
  }

  return node;
}

function hydrateDocumentation(
  node: DocBlockNode,
  documentation: FunctionDocumentation | undefined,
): DocBlockNode {
  if (documentation) {
    const hydrated: HydratedDocBlock = { ...node, hydration: documentation };

    return hydrated;
  }

  return node;
}

/** 付加情報を先に確定し、コメントの参照を共有しながら単一のASTへ適用する。 */
export function hydrateAst({
  ast,
  source,
  options = {},
  definitions = findAll(ast, 'functionDefinition'),
}: {
  readonly ast: FileNode;
  readonly source: string;
  readonly options?: HydrationOptions;
  readonly definitions?: readonly FunctionDefinitionNode[];
}): FileNode {
  const plan = hydrationPlan({ comments: ast.comments, source, options, definitions });

  if (
    plan.documentationByOffset.size === 0 &&
    plan.controlByOffset.size === 0 &&
    !ast.comments.some(isHydratedComment)
  ) {
    return ast;
  }

  return mapAst(ast, {
    transform: (node) => {
      if (node.kind === 'docBlock') {
        return hydrateDocumentation(node, plan.documentationByOffset.get(node.range.start.offset));
      } else if (node.kind === 'comment') {
        return hydrateComment(node, plan.controlByOffset.get(node.range.start.offset));
      }

      return node;
    },
    shouldVisit: (node) => {
      if (node.kind !== 'listItem') {
        return true;
      }

      // 先行コメントの位置ではなく、構文の範囲に含まれる関数定義の位置で絞り込む。
      const { start, end } = node.range;
      const { functionOffsets } = plan;
      const first = lowerBound(
        functionOffsets.length,
        (index) => functionOffsets[index] < start.offset,
      );

      return first < functionOffsets.length && functionOffsets[first] < end.offset;
    },
  });
}
