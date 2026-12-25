import { again, done, loop } from '../../util/loop';
import { pushStack, stackValues } from '../../util/stack';
import { hereDocEnd } from '../hereDocument';
import type { HereDocDelimiter } from '../hereDocument/contracts';
import type { ActiveProgress, DelimiterStep, ScanInput } from './progress';
import { replace } from './progress';

function pendingBodiesEnd({
  text,
  start,
  requests,
}: {
  readonly text: string;
  readonly start: number;
  readonly requests: readonly HereDocDelimiter[];
}): number | null {
  return loop<
    {
      readonly index: number;
      readonly offset: number;
    },
    number | null
  >({ index: 0, offset: start }, (bodyCursor) => {
    const request = requests[bodyCursor.index];

    if (!request) {
      return done(bodyCursor.offset);
    }

    const ending = hereDocEnd({ text, start: bodyCursor.offset, rules: request });

    return ending ? again({ index: bodyCursor.index + 1, offset: ending.end }) : done(null);
  });
}

export function readHereDocument(input: ScanInput, progress: ActiveProgress): DelimiterStep | null {
  const { text, readHeader } = input;
  const { index } = progress;
  const frame = progress.frames.value;
  const char = text[index];

  if (!('shell' in frame)) {
    return null;
  }

  if (readHeader && text.startsWith('<<', index) && !text.startsWith('<<<', index)) {
    const header = readHeader(index);

    if (header) {
      const request = {
        delimiter: header.delimiter,
        quoted: header.quoted,
        stripTabs: header.stripTabs,
      };

      return again(
        replace(progress, {
          frame: {
            ...frame,
            shell: { ...frame.shell, hereDocs: pushStack(request, frame.shell.hereDocs) },
          },
          index: header.end,
        }),
      );
    }
  }

  if (char === '\n' && frame.shell.hereDocs) {
    const ending = pendingBodiesEnd({
      text,
      start: index + 1,
      requests: [...stackValues(frame.shell.hereDocs)].toReversed(),
    });

    return ending === null
      ? done(null)
      : again(
          replace(progress, {
            frame: { ...frame, shell: { ...frame.shell, hereDocs: null, atCommandStart: true } },
            index: ending,
          }),
        );
  }

  return null;
}
