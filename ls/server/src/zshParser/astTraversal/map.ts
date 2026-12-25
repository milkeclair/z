import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack } from '../../util/stack';
import type { AstNode, AstNodeByKind, FileNode } from '../ast';
import type { ChildCursor } from './childCursor';
import { relatedChildCursor } from './children';
import { isNodeKind } from './kind';
import { type ChildMapper, childMapper } from './mapping';
import { rebuildNode } from './rebuildNode';

type Frame = {
  readonly node: AstNode;
  readonly children: ChildCursor | null;
};

type AstTransform = (node: AstNode) => AstNode;
type AstKind = AstNode['kind'];
type SyntaxTransforms = {
  readonly [Kind in AstKind]?: (node: AstNodeByKind[Kind]) => AstNodeByKind[Kind];
};

type MapPlan = {
  readonly transform: AstTransform | SyntaxTransforms;
  readonly shouldVisit?: (node: AstNode) => boolean;
};

type TransformIndex = {
  readonly mapped: Map<AstNode, AstNode>;
  readonly active: Set<AstNode>;
  readonly mapChild: ChildMapper;
};

/** 兄弟列の続きを保持し、未訪問で探索対象の子にだけ進む。 */
function descend({
  stack,
  child,
  index,
  shouldVisit,
}: {
  readonly stack: Stack<Frame>;
  readonly child: ChildCursor;
  readonly index: TransformIndex;
  readonly shouldVisit?: MapPlan['shouldVisit'];
}): Stack<Frame> {
  const frames = pushStack({ ...stack.value, children: child.tail() }, stack.next);

  if (shouldVisit && !shouldVisit(child.node)) {
    return frames;
  }

  if (index.active.has(child.node)) {
    throw new Error('Cyclic AST ownership');
  }

  if (index.mapped.has(child.node)) {
    return frames;
  }

  index.active.add(child.node);

  return pushStack({ node: child.node, children: relatedChildCursor(child.node) }, frames);
}

/** 子の変換結果を組み合わせて親を変換し、共有参照の対応を確定する。 */
function completeNode({
  node,
  index,
  transform,
}: {
  readonly node: AstNode;
  readonly index: TransformIndex;
  readonly transform: MapPlan['transform'];
}): void {
  const changed = loop<ChildCursor | null, boolean>(relatedChildCursor(node), (child) => {
    if (!child) {
      return done(false);
    }

    return (index.mapped.get(child.node) ?? child.node) !== child.node
      ? done(true)
      : again(child.tail());
  });
  const rebuilt = changed ? rebuildNode(node, index.mapChild) : node;
  const transformed = transformNode(rebuilt, transform);

  index.mapped.set(node, transformed);
  index.active.delete(node);
}

/** 種別を指定した変換は対応する型だけを受け取り、未指定の種別は元の構文を保持する。 */
function transformNode<Kind extends AstKind>(
  node: AstNodeByKind[Kind] & { readonly kind: Kind },
  transform: MapPlan['transform'],
): AstNodeByKind[Kind] {
  const transformed =
    typeof transform === 'function' ? transform(node) : (transform[node.kind]?.(node) ?? node);

  if (!isNodeKind(transformed, node.kind)) {
    throw new Error('AST transformation changed a node kind');
  }

  return transformed;
}

/** 関連辺を含む共有ノードを1回だけ変換する。shouldVisitがfalseの部分木は元の参照を保つ。 */
export function mapAst(file: FileNode, { transform, shouldVisit }: MapPlan): FileNode {
  // 訪問中の参照と変換済みの参照は、この変換に閉じた作業用索引として保持する。
  const mapped = new Map<AstNode, AstNode>();
  const index: TransformIndex = {
    mapped,
    active: new Set<AstNode>([file]),
    mapChild: childMapper(mapped),
  };
  const initial = pushStack<Frame>({ node: file, children: relatedChildCursor(file) });

  loop<Stack<Frame> | null, void>(initial, (stack) => {
    if (!stack) {
      return done(undefined);
    }

    const frame = stack.value;

    if (frame.children) {
      return again(descend({ stack, child: frame.children, index, shouldVisit }));
    }

    completeNode({ node: frame.node, index, transform });

    return again(stack.next);
  });

  return index.mapChild.node(file);
}
