import type { SourceRange } from '../../zshParser/source/location';
import type { Capture, Member } from './capture';

/** 編集中に終了マークが欠けた場合も、本体のソース位置を保持する。 */
export function capturedMethod({
  capture,
  end,
  isClosed,
}: {
  readonly capture: Extract<Capture, { kind: 'method' }>;
  readonly end: SourceRange;
  readonly isClosed: boolean;
}): Member {
  return {
    node: capture.node,
    information: {
      kind: 'classMethod',
      name: capture.name,
      access: capture.access,
      classOffset: capture.definition.node.range.start.offset,
      body: {
        kind: 'block',
        range: { start: capture.node.range.end, end: end.start },
        end: isClosed ? end : null,
      },
    },
  };
}
