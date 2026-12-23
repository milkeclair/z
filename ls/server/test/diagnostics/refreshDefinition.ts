import { TextDocument } from "vscode-languageserver-textdocument";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { environmentReference } from "./contractCacheEnvironmentReference";
import type {
	createDiagnosticProject,
	DiagnosticState,
} from "./contractCacheFixture";

export function refreshDefinition({
	project,
	text,
	previous = project,
	version = 1,
}: {
	readonly project: ReturnType<typeof createDiagnosticProject>;
	readonly text: string;
	readonly previous?: DiagnosticState;
	readonly version?: number;
}): DiagnosticState {
	const changed = TextDocument.create(
		project.definition.uri,
		"shellscript",
		version,
		text,
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.document, changed],
		previous: previous.snapshot,
	});

	return {
		snapshot,
		diagnostics: refreshDiagnosticSnapshot({
			snapshot,
			environment: environmentReference.read(),
			previous: previous.diagnostics,
		}),
	};
}
