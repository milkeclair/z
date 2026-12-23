import { DiagnosticSeverity } from "vscode-languageserver/node";
import { protocolRange } from "../resolution/protocolRange";
import type { ZshFileHydration } from "../zshHydrator";
import type { Diagnostics } from "./type";

export function syntaxDiagnostics(
	file: Pick<ZshFileHydration, "diagnostics">,
): readonly Diagnostics[] {
	return [
		...file.diagnostics.lexerDiagnostics.map(
			(diagnostic): Diagnostics => ({
				severity: DiagnosticSeverity.Error,
				code: diagnostic.kind,
				range: protocolRange(diagnostic.range),
				message: diagnostic.message,
				source: "z-ls/lexer",
			}),
		),
		...file.diagnostics.parserDiagnostics.map(
			(diagnostic): Diagnostics => ({
				severity: DiagnosticSeverity.Error,
				code: diagnostic.kind,
				range: protocolRange(diagnostic.range),
				message: diagnostic.message,
				source: "z-ls/parser",
			}),
		),
		...file.diagnostics.hydrationDiagnostics.map(
			(diagnostic): Diagnostics => ({
				severity: DiagnosticSeverity.Warning,
				code: diagnostic.kind,
				range: protocolRange(diagnostic.range),
				message: diagnostic.message,
				source: "z-ls/documentation",
			}),
		),
	];
}
