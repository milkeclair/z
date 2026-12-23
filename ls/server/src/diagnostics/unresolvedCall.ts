import { DiagnosticSeverity } from "vscode-languageserver/node";
import { functionCommand } from "../resolution/functionCommand";
import { protocolRange } from "../resolution/protocolRange";
import { appendItems } from "../util/appendItems";
import type { SourceRange } from "../zshParser/lexer";
import type { CallAnalysis, CommandInput } from "./calls";
import { ignored } from "./ignored";
import { isKnownCommand } from "./isKnownCommand";

export function unresolvedCall({
	previous,
	command,
	analysis,
	name,
	range,
}: CommandInput & {
	readonly name: string;
	readonly range: SourceRange;
}): CallAnalysis {
	const { context, options, mapRange } = analysis;

	if (context.autoloads.has(name) && functionCommand(command)) {
		return previous;
	}

	const unknown =
		isKnownCommand({ name, command, context }) === false &&
		(!options.ignores ||
			!ignored({
				controls: options.ignores,
				line: range.start.line,
				code: "undefined-command",
			}));

	return unknown
		? {
				targets: previous.targets,
				diagnostics: appendItems(previous.diagnostics, {
					severity: DiagnosticSeverity.Error,
					code: "undefined-command",
					range: protocolRange(mapRange(range)),
					source: "z-ls",
					message:
						name + " is not defined in the project or shell environment.",
				}),
			}
		: previous;
}
