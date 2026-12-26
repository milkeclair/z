import type { ListItemNode, PipelineNode } from '../zshParser/ast';

/** 前景で実行される項目から、論理演算やパイプの連結を持たないコマンドを取得する。 */
export function standalonePipeline(item: ListItemNode): PipelineNode | null {
  const { sublist, terminator } = item;
  const foreground =
    !terminator || terminator.type === 'newline' || terminator.type === 'semicolon';

  if (sublist.kind !== 'sublist' || !foreground || sublist.rest.length) {
    return null;
  }

  const pipeline = sublist.first;

  return !pipeline.prefix?.modifier && pipeline.rest.length === 0 ? pipeline : null;
}
