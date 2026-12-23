import type { CodeProgram } from "../embeddedCode";
import type { FunctionSnapshot } from "../refreshFunctions/main";
import type { FunctionTargets } from "../refreshFunctions/target";
import type { ZshFileHydration } from "../zshHydrator";
import type { ResolutionContext } from "./calls";
import { emptyShellEnvironment } from "./emptyShellEnvironment";
import type { FileFacts } from "./facts";
import type { Diagnostics } from "./type";

export type FileDiagnostics = {
	readonly input: {
		readonly file: ZshFileHydration;
		readonly version: number | null;
		readonly project: boolean;
	};
	readonly facts: FileFacts;
	readonly items: readonly Diagnostics[];
	readonly codePrograms: readonly CodeProgram[];
	readonly resultId: string;
};

export type DiagnosticSnapshot = {
	readonly revision: number;
	readonly targets: FunctionTargets;
	readonly context: ResolutionContext;
	readonly files: ReadonlyMap<string, FileDiagnostics>;
};

export function createDiagnosticSnapshot(): DiagnosticSnapshot {
	return {
		revision: 0,
		targets: new Map(),
		context: {
			environment: emptyShellEnvironment(),
			projectRoot: "",
			aliasesByKind: {
				aliases: new Set(),
				globalAliases: new Set(),
				suffixAliases: new Set(),
			},
			autoloads: new Set(),
			builtins: new Set(),
		},
		files: new Map(),
	};
}

export type DiagnosticInput = {
	readonly file: ZshFileHydration;
	readonly version: number | null;
	readonly project: boolean;
};

export type DiagnoseFileInput = {
	readonly snapshot: FunctionSnapshot;
	readonly input: DiagnosticInput;
	readonly facts: FileFacts;
	readonly context: ResolutionContext;
	readonly revision: number;
};
