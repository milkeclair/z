import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { protocolRange } from '../protocol/range';
import type { AnalysisDiagnostics } from '../zshHydrator';
import type { SourceRange } from '../zshParser/source/location';
import type { IgnoreControls } from './controls';
import { ignored } from './controls';
import type { Diagnostics } from './type';

type SyntaxDiagnosticOptions = {
  readonly mapRange?: (range: SourceRange) => SourceRange;
  readonly controls?: IgnoreControls;
};

export function syntaxDiagnostics(
  diagnostics: AnalysisDiagnostics,
  { mapRange, controls }: SyntaxDiagnosticOptions = {},
): readonly Diagnostics[] {
  const groups = [
    { diagnostics: diagnostics.lexer, source: 'z-ls/lexer', severity: DiagnosticSeverity.Error },
    { diagnostics: diagnostics.parser, source: 'z-ls/parser', severity: DiagnosticSeverity.Error },
    {
      diagnostics: diagnostics.documentation,
      source: 'z-ls/documentation',
      severity: DiagnosticSeverity.Warning,
    },
  ];

  return groups.flatMap(({ diagnostics, source, severity }) =>
    diagnostics
      .filter(({ range, kind }) => !controls || !ignored(controls, range.start.line, kind))
      .map(({ kind, range, message }) => ({
        severity,
        source,
        code: kind,
        range: protocolRange(mapRange ? mapRange(range) : range),
        message,
      })),
  );
}
