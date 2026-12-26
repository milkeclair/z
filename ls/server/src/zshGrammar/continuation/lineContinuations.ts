import { again, done, loop } from '../../util/loop';

const Continuation = '\\\n';

/** 論理的には無視される行継続を越え、次の物理オフセットを返す。 */
export function skipLineContinuations(text: string, start: number): number {
  return loop(start, (offset) =>
    text.startsWith(Continuation, offset) ? again(offset + Continuation.length) : done(offset),
  );
}
