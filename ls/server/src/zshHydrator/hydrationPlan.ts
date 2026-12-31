import type { CommentNode, FunctionDefinitionNode } from '../zshParser/ast';
import type { ControlComment, HydrationOptions } from './directive';
import { parseDirective } from './directive';
import { type FunctionDocumentation, parseFunctionDocumentation } from './documentation';

type HydrationPlan = {
  readonly documentationByOffset: ReadonlyMap<number, FunctionDocumentation>;
  readonly controlByOffset: ReadonlyMap<number, ControlComment>;
  readonly functionOffsets: readonly number[];
};

/** 使用例に含まれる制御コメントを、実際に適用するdirectiveから除く。 */
function controlComments({
  comments,
  exampleComments,
  options,
}: {
  readonly comments: readonly CommentNode[];
  readonly exampleComments: ReadonlySet<number>;
  readonly options: HydrationOptions;
}): ReadonlyMap<number, ControlComment> {
  const controls = new Map<number, ControlComment>();

  for (const comment of comments) {
    const offset = comment.range.start.offset;

    if (exampleComments.has(offset)) {
      continue;
    }

    const directive = parseDirective({ comment }, options);

    if (directive) {
      controls.set(offset, { kind: 'controlComment', directives: [directive.read()] });
    }
  }

  return controls;
}

/** 文書の解釈と制御コメントの適用対象を決め、AST変換に必要な位置索引だけを返す。 */
export function hydrationPlan({
  comments,
  source,
  options,
  definitions,
}: {
  readonly comments: readonly CommentNode[];
  readonly source: string;
  readonly options: HydrationOptions;
  readonly definitions: readonly FunctionDefinitionNode[];
}): HydrationPlan {
  const documentationByOffset = new Map<number, FunctionDocumentation>();
  const functionOffsets: number[] = [];
  const exampleComments = new Set<number>();

  for (const definition of definitions) {
    const leadingDoc = definition.leadingDoc;

    if (!leadingDoc) {
      continue;
    }

    const parsed = parseFunctionDocumentation({ comments: leadingDoc.comments, source, options });
    documentationByOffset.set(leadingDoc.range.start.offset, parsed.documentation);
    functionOffsets.push(definition.range.start.offset);

    for (const offset of parsed.exampleComments) {
      exampleComments.add(offset);
    }
  }

  return {
    documentationByOffset,
    controlByOffset: controlComments({ comments, exampleComments, options }),
    functionOffsets: functionOffsets.sort((left, right) => left - right),
  };
}
