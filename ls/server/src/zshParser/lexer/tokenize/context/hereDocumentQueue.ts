import type { HereDocRequest } from '../../../../zshGrammar/hereDocument/contracts';

/** コマンド内の here-document 宣言と、その本文の読み取り開始を管理する。 */
export type HereDocumentQueue = {
  readonly pendingRequests: readonly HereDocRequest[];
  readonly awaitingDelimiter: Pick<HereDocRequest, 'operatorOffset' | 'stripTabs'> | null;
  readonly isReady: boolean;
};

export function emptyHereDocs(): HereDocumentQueue {
  return { pendingRequests: [], awaitingDelimiter: null, isReady: false };
}
