import { pathToFileURL } from "node:url";
import type { ResolutionContext } from "../diagnostics/calls";
import { collectIgnoreControls } from "../diagnostics/controls";
import type { ShellEnvironment } from "../diagnostics/environment";
import {
	collectFileFacts,
	type Declarations,
	type FileFacts,
} from "../diagnostics/facts";
import { ignored } from "../diagnostics/ignored";
import { sameCallContracts } from "../diagnostics/sameCallContracts";
import {
	createDiagnosticSnapshot,
	type DiagnoseFileInput,
	type DiagnosticInput,
	type DiagnosticSnapshot,
	type FileDiagnostics,
} from "../diagnostics/snapshot";
import type { Diagnostics } from "../diagnostics/type";
import { analyzeEmbeddedCode } from "../embeddedCode";
import type { FunctionSnapshot } from "../refreshFunctions/main";
import type { ZshFileHydration } from "../zshHydrator";

function sameSet(
	left: ReadonlySet<string>,
	right: ReadonlySet<string>,
): boolean {
	return (
		left.size === right.size && [...left].every((value) => right.has(value))
	);
}

function resolutionContext({
	facts,
	environment,
	projectRoot,
	previous,
}: {
	readonly facts: readonly FileFacts[];
	readonly environment: ShellEnvironment;
	readonly projectRoot: string;
	readonly previous: ResolutionContext;
}): ResolutionContext {
	const declarations: Declarations = {
		aliasesByKind: {
			aliases: new Set(
				facts.flatMap((file) => [...file.declarations.aliasesByKind.aliases]),
			),
			globalAliases: new Set(
				facts.flatMap((file) => [
					...file.declarations.aliasesByKind.globalAliases,
				]),
			),
			suffixAliases: new Set(
				facts.flatMap((file) => [
					...file.declarations.aliasesByKind.suffixAliases,
				]),
			),
		},
		autoloads: new Set(
			facts.flatMap((file) => [...file.declarations.autoloads]),
		),
		builtins: new Set(facts.flatMap((file) => [...file.declarations.builtins])),
	};

	if (
		environment === previous.environment &&
		projectRoot === previous.projectRoot &&
		sameSet(
			declarations.aliasesByKind.aliases,
			previous.aliasesByKind.aliases,
		) &&
		sameSet(
			declarations.aliasesByKind.globalAliases,
			previous.aliasesByKind.globalAliases,
		) &&
		sameSet(
			declarations.aliasesByKind.suffixAliases,
			previous.aliasesByKind.suffixAliases,
		) &&
		sameSet(declarations.autoloads, previous.autoloads) &&
		sameSet(declarations.builtins, previous.builtins)
	) {
		return previous;
	}

	return { ...declarations, environment, projectRoot };
}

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

function diagnosticInputs(
	snapshot: Pick<FunctionSnapshot, "hydrator" | "documents">,
): ReadonlyMap<string, DiagnosticInput> {
	const projectInputs: ReadonlyMap<string, DiagnosticInput> = new Map(
		[...snapshot.hydrator.files.values()].map(
			(file): readonly [string, DiagnosticInput] => [
				pathToFileURL(file.origin.sourceFile).href,
				{ file, version: null, project: true },
			],
		),
	);
	const inputs: ReadonlyMap<string, DiagnosticInput> = new Map([
		...projectInputs,
		...[...snapshot.documents].map(
			([uri, document]): readonly [string, DiagnosticInput] => [
				uri,
				{
					file: document.file,
					version: document.version,
					project: projectInputs.has(uri),
				},
			],
		),
	]);

	return inputs;
}

function diagnoseFile({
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

export function refreshDiagnosticSnapshot({
	snapshot,
	environment,
	previous = createDiagnosticSnapshot(),
}: {
	readonly snapshot: FunctionSnapshot;
	readonly environment: ShellEnvironment;
	readonly previous?: DiagnosticSnapshot;
}): DiagnosticSnapshot {
	const inputs = diagnosticInputs(snapshot);
	const facts = new Map(
		[...inputs].map(([uri, input]) => [
			uri,
			previous.files.get(uri)?.file === input.file
				? (previous.files.get(uri)?.facts ?? collectFileFacts(input.file))
				: collectFileFacts(input.file),
		]),
	);
	const projectFacts = [...inputs]
		.flatMap(([uri, input]) => (input.project ? [facts.get(uri)] : []))
		.filter((file): file is FileFacts => file !== undefined);
	const context = resolutionContext({
		facts: projectFacts,
		environment,
		projectRoot: snapshot.hydrator.projectRoot,
		previous: previous.context,
	});
	const reusableContracts = sameCallContracts(
		previous.targets,
		snapshot.targets,
	);

	const revision = previous.revision + 1;
	const entries = [...inputs].flatMap(
		([uri, input]): readonly (readonly [string, FileDiagnostics])[] => {
			const cached = previous.files.get(uri);
			const current = facts.get(uri);

			if (!current) {
				return [];
			}

			if (
				cached &&
				cached.file === input.file &&
				cached.version === input.version &&
				cached.project === input.project &&
				reusableContracts &&
				previous.context === context
			) {
				return [[uri, cached]];
			}

			return [
				[
					uri,
					diagnoseFile({ snapshot, input, facts: current, context, revision }),
				],
			];
		},
	);
	const files: ReadonlyMap<string, FileDiagnostics> = new Map(entries);

	if (
		previous.context === context &&
		previous.targets === snapshot.targets &&
		files.size === previous.files.size &&
		[...files].every(([uri, file]) => previous.files.get(uri) === file)
	) {
		return previous;
	}

	return { revision, files, targets: snapshot.targets, context };
}
