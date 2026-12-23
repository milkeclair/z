import { DiagnosticSeverity } from "vscode-languageserver/node";
import { collectIgnoreControls } from "../diagnostics/controls";
import { ignored } from "../diagnostics/ignored";
import type { Diagnostics } from "../diagnostics/type";
import { protocolRange } from "../resolution/protocolRange";
import { codeRange } from "./codeRange";
import type { CodeProgram } from "./index";

export function embeddedSyntax(program: CodeProgram): readonly Diagnostics[] {
	if (!program.nesting.complete) {
		return [];
	}

	const child = program.scope.file;
	const controls = collectIgnoreControls(child);
	const syntax = [
		...child.diagnostics.lexerDiagnostics.map((diagnostic) => ({
			kind: diagnostic.kind,
			range: diagnostic.range,
			message: diagnostic.message,
			source: "z-ls/lexer",
		})),
		...child.diagnostics.parserDiagnostics.map((diagnostic) => ({
			kind: diagnostic.kind,
			range: diagnostic.range,
			message: diagnostic.message,
			source: "z-ls/parser",
		})),
		...child.diagnostics.hydrationDiagnostics.map((diagnostic) => ({
			kind: diagnostic.kind,
			range: diagnostic.range,
			message: diagnostic.message,
			source: "z-ls/documentation",
		})),
	];

	return syntax
		.filter(
			(diagnostic) =>
				!ignored({
					controls,
					line: diagnostic.range.start.line,
					code: diagnostic.kind,
				}),
		)
		.map(
			(diagnostic): Diagnostics => ({
				severity:
					diagnostic.source === "z-ls/documentation"
						? DiagnosticSeverity.Warning
						: DiagnosticSeverity.Error,
				code: diagnostic.kind,
				range: protocolRange(
					codeRange(program.mapping.source, diagnostic.range),
				),
				message: diagnostic.message,
				source: diagnostic.source,
			}),
		);
}
