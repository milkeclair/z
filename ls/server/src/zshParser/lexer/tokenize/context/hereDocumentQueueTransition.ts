import { hereDocDelimiter } from '../../../../zshGrammar/delimiters';
import type { Token } from '../../../token';
import { isOperator } from '../../../token';
import type { HereDocumentQueue } from './hereDocumentQueue';

export function advanceHereDocs(
  queue: HereDocumentQueue,
  commandToken: Token | null,
): HereDocumentQueue {
  const stopped = queue.isReady ? { ...queue, isReady: false } : queue;

  if (commandToken === null) {
    return stopped;
  }

  if (
    isOperator(commandToken, 'redirect') &&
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
