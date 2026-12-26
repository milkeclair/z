import { again, done, loop } from '../../../util/loop';

type ScanContext<Progress> = {
  readonly initial: Progress;
  readonly isComplete: (current: Progress) => boolean;
  readonly advance: (current: Progress) => Progress;
};

export function scan<Progress>({ initial, isComplete, advance }: ScanContext<Progress>): Progress {
  return loop(initial, (current) =>
    isComplete(current) ? done(current) : again(advance(current)),
  );
}
