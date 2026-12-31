import type { CommentNode } from '../../zshParser/ast';
import { commentPayload } from '../comment';
import { type HydrationOptions, parseDirective } from '../directive';

export type SectionKind = 'reply' | 'returns' | 'example';

type CommentEvent =
  | {
      readonly kind: 'section';
      readonly sectionKind: SectionKind;
      readonly indent: number;
      readonly text: string;
    }
  | { readonly kind: 'directive' }
  | { readonly kind: 'parameter' }
  | { readonly kind: 'text'; readonly text: string };

const sectionHeaders: readonly { readonly kind: SectionKind; readonly prefix: string }[] = [
  { kind: 'reply', prefix: 'REPLY:' },
  { kind: 'returns', prefix: 'return:' },
  { kind: 'example', prefix: 'example:' },
];

/** 使用例内の行はコメント記号の後のインデントを保持する。 */
function exampleText(comment: string): string {
  if (comment.startsWith('# ')) {
    return comment.slice(2);
  }

  return comment.startsWith('#') ? comment.slice(1) : comment;
}

/** セクションの状態から、現在のコメントがどの文書要素を構成するか判断する。 */
export function commentEvent({
  comment,
  section,
  options,
}: {
  readonly comment: CommentNode;
  readonly section: { readonly kind: SectionKind; readonly indent: number } | null;
  readonly options: HydrationOptions;
}): CommentEvent {
  const payload = commentPayload(comment);
  const { text, start } = payload;
  const header = sectionHeaders.find(({ prefix }) => text.startsWith(prefix));

  if (header && !(section?.kind === 'example' && start > section.indent)) {
    return {
      kind: 'section',
      sectionKind: header.kind,
      indent: start,
      text: text.slice(header.prefix.length).trimStart(),
    };
  }

  if (section?.kind === 'example') {
    return { kind: 'text', text: exampleText(comment.text) };
  }

  if (parseDirective({ comment, payload }, options)) {
    return { kind: 'directive' };
  }

  if (text.startsWith('$')) {
    return { kind: 'parameter' };
  }

  return { kind: 'text', text };
}
