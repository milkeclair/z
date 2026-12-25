import type { Token } from '../token';
import type { HereDocumentQueue } from './hereDocumentQueue';
import { hereDocDelimiter } from './heredoc';

export function advanceHereDocs(
  queue: HereDocumentQueue,
  commandToken: Token | null,
): HereDocumentQueue {
  const stopped = queue.isReady ? { ...queue, isReady: false } : queue;

  if (commandToken === null) {
    return stopped;
  }

  if (
    commandToken.operatorKind === 'redirect' &&
    (commandToken.value === '<<' || commandToken.value === '<<-')
  ) {
    return {
      ...stopped,
      awaitingDelimiter: {
        operatorOffset: commandToken.range.start.offset,
        stripTabs: commandToken.value === '<<-',
      },
    };
  }

  const header = queue.awaitingDelimiter;

  if (header && commandToken.kind === 'word') {
    return {
      ...stopped,
      pendingRequests: [
        ...queue.pendingRequests,
        { ...header, ...hereDocDelimiter(commandToken.value, header.stripTabs) },
      ],
      awaitingDelimiter: null,
    };
  }

  if (commandToken.kind === 'newline') {
    return { ...stopped, isReady: queue.pendingRequests.length > 0, awaitingDelimiter: null };
  }

  return stopped;
}
