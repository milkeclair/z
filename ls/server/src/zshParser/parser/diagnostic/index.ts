import { stackInsertionOrder } from '../../../util/stack';
import type { ParserDiagnosticKind } from '../../ast';
import type { SourceRange } from '../../source/location';

export type ParserDiagnostic = {
  readonly kind: ParserDiagnosticKind;
  readonly message: string;
  readonly sourceFile: string;
  readonly range: SourceRange;
};

/** 解析途中の診断はまとまりで保持し、確定時に発生順へ戻す。 */
export type DiagnosticLog = {
  readonly value: readonly ParserDiagnostic[];
  readonly next: DiagnosticLog;
  readonly collect: () => readonly ParserDiagnostic[];
} | null;

export function appendDiagnostics(
  log: DiagnosticLog,
  diagnostics: readonly ParserDiagnostic[],
): DiagnosticLog {
  if (diagnostics.length === 0) {
    return log;
  }

  const batch = {
    value: diagnostics,
    next: log,
    collect: (): readonly ParserDiagnostic[] => stackInsertionOrder(batch).flat(),
  };

  return batch;
}
