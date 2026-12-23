import { DiagnosticSeverity } from "vscode-languageserver/node";
import { protocolRange } from "../resolution/protocolRange";
import { documentationOf } from "../zshHydrator/documentationOf";
import type { Usage } from "./facts";
import type { Diagnostics } from "./type";

export function unusedArguments(usage: Usage): readonly Diagnostics[] {
	if (usage.references.all || usage.uncertain) {
		return [];
	}

	return (documentationOf(usage.definition)?.sections.parameters ?? []).flatMap(
		(parameter): readonly Diagnostics[] => {
			const used =
				parameter.kind === "positionalParameterDoc"
					? usage.references.positions.has(parameter.position)
					: parameter.kind === "namedParameterDoc"
						? usage.references.names.has(parameter.name)
						: false;

			if (used) {
				return [];
			}

			const name =
				parameter.kind === "positionalParameterDoc"
					? "$" + parameter.position
					: parameter.kind === "namedParameterDoc"
						? parameter.name
						: "$" + parameter.parameter;

			return [
				{
					severity: DiagnosticSeverity.Warning,
					code: "unused-argument",
					range: protocolRange(parameter.annotation.markerRange),
					message: "Argument '" + name + "' is never used.",
					source: "z-ls",
				},
			];
		},
	);
}
