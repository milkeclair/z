import { directivesOf } from '../zshHydrator/directivesOf';
import type { CommentNode } from '../zshParser/ast';

export type IgnoreControls = {
  readonly matches: (line: number, code?: string) => boolean;
};

/** 付加済みコメントから制御情報を集める。説明文や例示内の文字列では診断を抑制しない。 */
export function collectIgnoreControls(comments: readonly CommentNode[]): IgnoreControls {
  const controls = new Map<number, ReadonlySet<string>>();

  for (const comment of comments) {
    for (const directive of directivesOf(comment)) {
      if (directive.namespace === 'zls' && directive.invocation?.command === 'ignore') {
        controls.set(
          comment.range.start.line,
          new Set(directive.invocation.arguments.map((argument) => argument.value)),
        );
      }
    }
  }

  return {
    matches(line, code) {
      const codes = controls.get(line);

      return codes !== undefined && (codes.size === 0 || (code !== undefined && codes.has(code)));
    },
  };
}
