import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { ParserDiagnosticKind } from '../../ast';
import type { SourceRange } from '../../source/location';

export type ParserDiagnostic = {
  readonly kind: ParserDiagnosticKind;
  readonly message: string;
  readonly sourceFile: string;
  readonly range: SourceRange;
};

/** 解析途中の診断はまとまりで保持し、確定時に発生順へ戻す。 */
export type DiagnosticLog = Stack<readonly ParserDiagnostic[]> | null;

export function appendDiagnostics(
  log: DiagnosticLog,
  diagnostics: readonly ParserDiagnostic[],
): DiagnosticLog {
  return diagnostics.length === 0 ? log : pushStack(diagnostics, log);
}

export function collectDiagnostics(log: DiagnosticLog): readonly ParserDiagnostic[] {
  return Array.from(stackValues(log)).toReversed().flat();
}
