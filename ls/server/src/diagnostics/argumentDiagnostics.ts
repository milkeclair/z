import { DiagnosticSeverity } from "vscode-languageserver/node";
import { namedKey } from "../resolution/namedKey";
import { protocolRange } from "../resolution/protocolRange";
import { addValue } from "../util/addValue";
import { makeSet } from "../util/makeSet";
import { documentationOf } from "../zshHydrator/documentationOf";
import type {
	FunctionDefinitionNode,
	SimpleCommandNode,
} from "../zshParser/ast";
import type { SourceRange } from "../zshParser/lexer";
import type { ResolutionContext } from "./commandResolution";
import type { Diagnostics } from "./type";
import { uncertainWord } from "./uncertainWord";

export function argumentDiagnostics({
	command,
	definition,
	context,
	mapRange,
}: {
	readonly command: Pick<SimpleCommandNode, "invocation" | "range">;
	readonly definition: FunctionDefinitionNode;
	readonly context: ResolutionContext;
	readonly mapRange: (range: SourceRange) => SourceRange;
}): readonly Diagnostics[] {
	const parameters = documentationOf(definition)?.sections.parameters ?? [];

	if (
		!parameters.length ||
		command.invocation.arguments.some((word) => uncertainWord(word, context))
	) {
		return [];
	}

	const supplied = suppliedParameters(parameters, command);
	const { present, positional } = supplied;
	const range = protocolRange(
		mapRange(command.invocation.commandName?.range ?? command.range),
	);
	const positionalDiagnostics = missingPositions({
		parameters,
		positional,
		range,
	});
	const namedDiagnostics = parameters.flatMap(
		(parameter): readonly Diagnostics[] =>
			parameter.kind === "namedParameterDoc" &&
			!parameter.annotation.optional &&
			!present.has(parameter.name)
				? [
						{
							severity: DiagnosticSeverity.Error,
							code: "missing-named-argument",
							range,
							source: "z-ls",
							message: "Missing required named argument: " + parameter.name,
						},
					]
				: [],
	);

	return [...positionalDiagnostics, ...namedDiagnostics];
}

function suppliedParameters(
	parameters: readonly import("../zshHydrator").ParameterDoc[],
	command: Pick<SimpleCommandNode, "invocation">,
) {
	const named = new Set(
		parameters
			.filter((parameter) => parameter.kind === "namedParameterDoc")
			.map((parameter) => parameter.name),
	);
	const supplied = command.invocation.arguments.reduce(
		(current, word) => {
			const key = namedKey(word);

			return key && named.has(key)
				? {
						positional: current.positional,
						present: addValue(current.present, key),
					}
				: { present: current.present, positional: current.positional + 1 };
		},
		{ present: makeSet<string>(), positional: 0 },
	);

	return supplied;
}

function missingPositions({
	parameters,
	positional,
	range,
}: {
	readonly parameters: readonly import("../zshHydrator").ParameterDoc[];
	readonly positional: number;
	readonly range: ReturnType<typeof protocolRange>;
}) {
	const missing = parameters.filter(
		(parameter) =>
			parameter.kind === "positionalParameterDoc" &&
			!parameter.annotation.optional &&
			parameter.position > positional,
	);

	const positionalDiagnostics: readonly Diagnostics[] = missing.length
		? [
				{
					severity: DiagnosticSeverity.Error,
					code: "missing-positional-argument",
					range,
					source: "z-ls",
					message:
						"Missing required argument(s): " +
						missing
							.map((parameter) =>
								parameter.kind === "positionalParameterDoc"
									? "$" + parameter.position
									: "",
							)
							.join(", "),
				},
			]
		: [];

	return positionalDiagnostics;
}
