import { collectIgnoreControls } from "../diagnostics/controls";
import { ignored } from "../diagnostics/ignored";
import type {
	DiagnoseFileInput,
	FileDiagnostics,
} from "../diagnostics/snapshot";
import type { Diagnostics } from "../diagnostics/type";
import { analyzeEmbeddedCode } from "../embeddedCode";
import type { ZshFileHydration } from "../zshHydrator";
import { resolutionContext } from "./resolutionContext";

function suppressed(
	file: ZshFileHydration,
	diagnostics: readonly Diagnostics[],
): readonly Diagnostics[] {
	const controls = collectIgnoreControls(file);

	return diagnostics.filter(
		(diagnostic) =>
			!ignored({
				controls,
				line: diagnostic.range.start.line,
				code: diagnostic.code,
			}),
	);
}

export function diagnoseFile({
	snapshot,
	input,
	facts,
	context,
	revision,
}: DiagnoseFileInput): FileDiagnostics {
	const local = input.project
		? context
		: resolutionContext({
				facts: [facts],
				environment: context.environment,
				projectRoot: context.projectRoot,
				previous: context,
			});
	const effective = input.project
		? context
		: {
				...context,
				aliasesByKind: {
					aliases: new Set([
						...context.aliasesByKind.aliases,
						...local.aliasesByKind.aliases,
					]),
					globalAliases: new Set([
						...context.aliasesByKind.globalAliases,
						...local.aliasesByKind.globalAliases,
					]),
					suffixAliases: new Set([
						...context.aliasesByKind.suffixAliases,
						...local.aliasesByKind.suffixAliases,
					]),
				},
				autoloads: new Set([...context.autoloads, ...local.autoloads]),
				builtins: new Set([...context.builtins, ...local.builtins]),
			};
	const embedded = analyzeEmbeddedCode({
		snapshot,
		file: input.file,
		calls: facts.calls,
		context: effective,
	});

	return {
		...input,
		facts,
		resultId: String(revision),
		codePrograms: embedded.programs,
		items: suppressed(input.file, [
			...facts.base,
			...embedded.diagnostics,
		]).toSorted(
			(left, right) =>
				left.range.start.line - right.range.start.line ||
				left.range.start.character - right.range.start.character,
		),
	};
}
