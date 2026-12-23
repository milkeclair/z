import { pathToFileURL } from "node:url";
import type { ShellEnvironment } from "../diagnostics/environment";
import { collectFileFacts, type FileFacts } from "../diagnostics/facts";
import { sameCallContracts } from "../diagnostics/sameCallContracts";
import {
	createDiagnosticSnapshot,
	type DiagnosticInput,
	type DiagnosticSnapshot,
	type FileDiagnostics,
} from "../diagnostics/snapshot";
import type { FunctionSnapshot } from "../refreshFunctions/main";
import { diagnoseFile } from "./diagnoseFile";
import { resolutionContext } from "./resolutionContext";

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
	const { projectFacts, facts } = collectProjectFacts(inputs, previous);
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
				cached.input.file === input.file &&
				cached.input.version === input.version &&
				cached.input.project === input.project &&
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

function collectProjectFacts(
	inputs: ReadonlyMap<string, DiagnosticInput>,
	previous: Pick<DiagnosticSnapshot, "files">,
) {
	const facts = new Map(
		[...inputs].map(([uri, input]) => [
			uri,
			previous.files.get(uri)?.input.file === input.file
				? (previous.files.get(uri)?.facts ?? collectFileFacts(input.file))
				: collectFileFacts(input.file),
		]),
	);
	const projectFacts = [...inputs]
		.flatMap(([uri, input]) => (input.project ? [facts.get(uri)] : []))
		.filter((file): file is FileFacts => file !== undefined);

	return { projectFacts, facts };
}
