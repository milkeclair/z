import type { Capture, ClassDirective, State } from './capture';
import { isMethodEnd } from './isMethodEnd';
import { methodArguments } from './methodArguments';
import { withCapture } from './withCapture';

/** 拒否した定義のメンバーや終端を、外側で収集中のクラスへ混ぜない。 */
export function applyRejectedDirective({
  directive,
  capture,
  collection,
}: {
  readonly directive: ClassDirective;
  readonly capture: Extract<Capture, { kind: 'rejected' }>;
  readonly collection: State;
}): State {
  if (!directive.position.standalone) {
    return collection;
  }

  if (capture.methodDepth !== null) {
    return isMethodEnd(directive, capture.methodDepth)
      ? withCapture({
          collection,
          scope: directive.scope,
          capture: { ...capture, methodDepth: null },
        })
      : collection;
  }

  if (directive.name === 'z.cls.draw') {
    return withCapture({
      collection,
      scope: directive.scope,
      capture: {
        kind: 'rejected',
        outer: capture,
        methodDepth: null,
      },
    });
  }

  if (directive.name === 'z.cls.drew' && directive.args.length === 0) {
    return withCapture({ collection, scope: directive.scope, capture: capture.outer ?? null });
  }

  const method = directive.name === 'z.cls.method' ? methodArguments(directive.command) : null;

  return method && !method.body
    ? withCapture({
        collection,
        scope: directive.scope,
        capture: { ...capture, methodDepth: directive.position.depth },
      })
    : collection;
}
